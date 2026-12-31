// Downloads every cited source and records which ones changed.
import { createHash } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import type { getNeonPool } from "@workspace/db/neon";
import { extractText as extractPdfText, getDocumentProxy } from "unpdf";
import {
  absentNumbers,
  dataService,
  figureNumbers,
  isAllowedSourceUrl,
  nextState,
  normalizeSourceText,
  type Seen,
  type SourceRow,
} from "./source-check-rules";

type Pool = ReturnType<typeof getNeonPool>;
type Queryable = Pick<Pool, "query">;

const TIME_LIMIT_MS = 90_000;
const SIZE_LIMIT = 100 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const AT_ONCE = 4;

export type Fetched =
  | { body: Uint8Array; contentType: string }
  | { failure: "unreachable" | "too_large" };

const UNREACHABLE = { failure: "unreachable" } as const;
const TOO_LARGE = { failure: "too_large" } as const;

async function readLimited(response: Response): Promise<Uint8Array | null> {
  if (Number(response.headers.get("content-length")) > SIZE_LIMIT) {
    await response.body?.cancel();
    return null;
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.length;
    if (size > SIZE_LIMIT) return null;
    chunks.push(chunk);
  }
  return new Uint8Array(Buffer.concat(chunks));
}

/** Government hosts can answer 200 with an error or maintenance page. */
function isErrorPage(url: string, address: string, body: Uint8Array): boolean {
  if (new URL(address).pathname === "/error") return true;
  const wantsPdf = /\.pdf$/i.test(new URL(url).pathname);
  return wantsPdf && Buffer.from(body.subarray(0, 5)).toString() !== "%PDF-";
}

/** One download. Every address, including each redirect, must be an allowed one. */
async function download(url: string): Promise<Fetched> {
  const signal = AbortSignal.timeout(TIME_LIMIT_MS);
  let address = url;
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      if (!isAllowedSourceUrl(address)) return UNREACHABLE;
      const response = await fetch(address, { redirect: "manual", signal });
      const location = response.headers.get("location");
      if (response.status >= 300 && response.status < 400 && location) {
        await response.body?.cancel();
        address = new URL(location, address).toString();
        continue;
      }
      if (!response.ok) {
        await response.body?.cancel();
        return UNREACHABLE;
      }
      const body = await readLimited(response);
      if (!body) return TOO_LARGE;
      if (isErrorPage(url, address, body)) return UNREACHABLE;
      return { body, contentType: response.headers.get("content-type") ?? "" };
    }
  } catch {
    return UNREACHABLE;
  }
  return UNREACHABLE;
}

/** The address to download: the page itself, or its official data service. */
async function requestUrl(url: string): Promise<string | null> {
  const service = dataService(url);
  if (!service) return url;
  if (service.kind === "document") return service.url;
  const list = await download("https://www.ecfr.gov/api/versioner/v1/titles.json");
  if ("failure" in list) return null;
  try {
    const { titles } = JSON.parse(new TextDecoder().decode(list.body)) as {
      titles: { number: number; up_to_date_as_of: string }[];
    };
    const date = titles.find((title) => title.number === service.title)?.up_to_date_as_of;
    if (!date) return null;
    return `https://www.ecfr.gov/api/versioner/v1/full/${date}/title-${service.title}.xml?part=${service.part}&section=${service.section}`;
  } catch {
    return null;
  }
}

export async function fetchSource(url: string, pauseMs = 5000): Promise<Fetched> {
  const attempt = async () => {
    const address = await requestUrl(url);
    return address ? download(address) : UNREACHABLE;
  };
  const first = await attempt();
  if (!("failure" in first) || first.failure !== "unreachable") return first;
  await sleep(pauseMs);
  return attempt();
}

export async function extractText(body: Uint8Array, contentType: string): Promise<string> {
  if (Buffer.from(body.subarray(0, 5)).toString() === "%PDF-") {
    const document = await getDocumentProxy(body);
    try {
      const { text } = await extractPdfText(document, { mergePages: true });
      return normalizeSourceText(text, "text");
    } finally {
      await document.cleanup();
    }
  }
  const markup = /html|xml/i.test(contentType);
  return normalizeSourceText(new TextDecoder().decode(body), markup ? "html" : "text");
}

type Figure = { key: string; numbers: string[] };

/** Every cited https address, with the tax numbers that cite it. */
async function citedSources(client: Queryable): Promise<Map<string, Figure[]>> {
  const { rows } = await client.query<{ url: string; key: string | null; value_text: string | null }>(`
    SELECT authority_url AS url, parameter_key AS key, value_text FROM tax_parameters WHERE status = 'active'
    UNION ALL
    SELECT source->>'url', NULL, NULL FROM guides, jsonb_array_elements(sources) source WHERE status = 'published'
    UNION ALL
    SELECT source->>'url', NULL, NULL FROM pub_corrections, jsonb_array_elements(primary_sources) source`);
  const sources = new Map<string, Figure[]>();
  for (const { url, key, value_text } of rows) {
    if (!url?.startsWith("https://")) continue;
    const figures = sources.get(url) ?? [];
    if (key) figures.push({ key, numbers: figureNumbers(value_text ?? "") });
    sources.set(url, figures);
  }
  return sources;
}

async function look(fetched: Fetched, figures: Figure[]): Promise<Seen> {
  if ("failure" in fetched) return fetched;
  let text: string;
  try {
    text = await extractText(fetched.body, fetched.contentType);
  } catch {
    return UNREACHABLE;
  }
  const present: string[] = [];
  const absent: string[] = [];
  for (const { key, numbers } of figures) {
    const missing = new Set(absentNumbers(text, numbers));
    for (const number of numbers) {
      (missing.has(number) ? absent : present).push(`${key}:${number}`);
    }
  }
  const sha256 = createHash("sha256").update(text).digest("hex");
  // Two tax years can share a key and a number.
  return { sha256, present: [...new Set(present)], absent: [...new Set(absent)] };
}

/** Writes one result and reports whether the source changed in this run. */
async function save(client: Queryable, url: string, seen: Seen, now: Date) {
  const { rows } = await client.query<SourceRow>("SELECT * FROM source_checks WHERE url = $1", [url]);
  const row = nextState(rows[0] ?? null, seen, now);
  const changed = row.changed_at?.getTime() === now.getTime();
  await client.query(
    `INSERT INTO source_checks (url, content_sha256, last_checked_at, last_status, failures_in_a_row,
       changed_at, seen_figures, baseline_absent, newly_absent)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (url) DO UPDATE SET content_sha256 = $2, last_checked_at = $3, last_status = $4,
       failures_in_a_row = $5, changed_at = $6, seen_figures = $7, baseline_absent = $8, newly_absent = $9`,
    [
      url,
      row.content_sha256,
      row.last_checked_at,
      row.last_status,
      row.failures_in_a_row,
      row.changed_at,
      JSON.stringify(row.seen_figures),
      JSON.stringify(row.baseline_absent),
      JSON.stringify(row.newly_absent),
    ],
  );
  if (changed) {
    await client.query(
      `UPDATE guides SET source_changed_urls = array_append(coalesce(source_changed_urls, '{}'), $1)
       WHERE status = 'published'
         AND sources @> jsonb_build_array(jsonb_build_object('url', $1::text))
         AND NOT coalesce(source_changed_urls, '{}') @> ARRAY[$1]`,
      [url],
    );
  }
  return { changed, listed: row.last_status !== "ok" };
}

export interface RunResult {
  checked: number;
  changed: number;
  unreachable: number;
  skipped?: boolean;
}

export async function runSourceCheck(
  pool: Pool,
  deps: { fetch: (url: string) => Promise<Fetched>; now: () => Date } = {
    fetch: fetchSource,
    now: () => new Date(),
  },
): Promise<RunResult> {
  const client = await pool.connect();
  const result: RunResult = { checked: 0, changed: 0, unreachable: 0 };
  try {
    const lock = await client.query("SELECT pg_try_advisory_lock(hashtext('source-check')) AS held");
    if (!lock.rows[0].held) return { ...result, skipped: true };
    try {
      const sources = await citedSources(client);
      await client.query("DELETE FROM source_checks WHERE NOT url = ANY($1)", [[...sources.keys()]]);
      // A guide that stopped citing a changed source would otherwise stay flagged for good.
      await client.query(`
        UPDATE guides g SET source_changed_urls = ARRAY(
          SELECT u FROM unnest(g.source_changed_urls) u WHERE g.sources @> jsonb_build_array(jsonb_build_object('url', u)))
        WHERE EXISTS (
          SELECT 1 FROM unnest(g.source_changed_urls) u WHERE NOT g.sources @> jsonb_build_array(jsonb_build_object('url', u)))`);
      const queue = [...sources];
      // Downloads overlap; the one database connection takes the results in turn.
      let saved: Promise<void> = Promise.resolve();
      let failed = 0;
      await Promise.all(
        Array.from({ length: AT_ONCE }, async () => {
          for (let next = queue.pop(); next; next = queue.pop()) {
            const [url, figures] = next;
            const seen = await look(await deps.fetch(url), figures);
            saved = saved.then(async () => {
              if ("failure" in seen) failed += 1;
              // Stamped when saved, so a check-off made during the run cannot cover it.
              const outcome = await save(client, url, seen, deps.now());
              result.checked += 1;
              if (outcome.changed) result.changed += 1;
              if (outcome.listed) result.unreachable += 1;
            });
            await saved;
          }
        }),
      );
      // Left unrecorded, so the desk warns, when most downloads failed.
      if (failed * 2 > result.checked) return result;
      await client.query(
        `INSERT INTO source_check_runs (id, completed_at, checked, changed, unreachable)
         VALUES (1, $1, $2, $3, $4)
         ON CONFLICT (id) DO UPDATE SET completed_at = $1, checked = $2, changed = $3, unreachable = $4`,
        [deps.now(), result.checked, result.changed, result.unreachable],
      );
      return result;
    } finally {
      await client.query("SELECT pg_advisory_unlock(hashtext('source-check'))");
    }
  } finally {
    client.release();
  }
}
