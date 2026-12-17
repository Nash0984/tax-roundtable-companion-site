import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { closeNeonPool, getNeonPool } from "@workspace/db/neon";

const execFileAsync = promisify(execFile);

const MAX_CHUNK_CHARS = 1_150;
const CHUNK_OVERLAP_CHARS = 120;
const MIN_CHUNK_CHARS = 40;
const PDF_FETCH_TIMEOUT_MS = 60_000;

export interface PublicationRecord {
  id: string;
  pub_code: string;
  title: string;
  tax_year: number | null;
  official_url: string;
}

export interface ChunkRecord {
  publicationId: string;
  sourceKey: string;
  pubCode: string;
  sourceTitle: string;
  taxYear: number | null;
  sectionHeading: string;
  pageNumber: number;
  chunkIndex: number;
  content: string;
  contentSha256: string;
  sourceUrl: string;
}

export function computeContentSha256(content: string): string {
  return createHash("sha256").update(content, "utf8").digest("hex");
}

function extractHeading(pageText: string): string {
  for (const rawLine of pageText.split(/\r?\n/)) {
    const line = rawLine.replace(/\s+/g, " ").trim();
    if (line.length < 4 || line.length > 110) continue;
    if (/^(page\s+\d+|\d+)$/i.test(line)) continue;
    return line;
  }
  return "";
}

function splitPageIntoChunks(normalizedText: string): string[] {
  if (normalizedText.length <= MAX_CHUNK_CHARS) {
    return normalizedText.length >= MIN_CHUNK_CHARS ? [normalizedText] : [];
  }

  const chunks: string[] = [];
  let start = 0;

  while (start < normalizedText.length) {
    let end = Math.min(start + MAX_CHUNK_CHARS, normalizedText.length);
    if (end < normalizedText.length) {
      const boundary = normalizedText.lastIndexOf(" ", end);
      if (boundary > start + Math.floor(MAX_CHUNK_CHARS * 0.6)) {
        end = boundary;
      }
    }
    const slice = normalizedText.slice(start, end).trim();
    if (slice.length >= MIN_CHUNK_CHARS) {
      chunks.push(slice);
    }
    if (end >= normalizedText.length) break;
    start = Math.max(end - CHUNK_OVERLAP_CHARS, start + 1);
  }

  return chunks;
}

export function chunkPdfPages(
  publication: PublicationRecord,
  rawPdfText: string,
): ChunkRecord[] {
  const pages = rawPdfText.split("\f");
  const records: ChunkRecord[] = [];

  pages.forEach((rawPage, idx) => {
    const pageNumber = idx + 1;
    const normalized = rawPage.replace(/\s+/g, " ").trim();
    if (normalized.length < MIN_CHUNK_CHARS) return;

    const sectionHeading = extractHeading(rawPage);
    const pageChunks = splitPageIntoChunks(normalized);

    pageChunks.forEach((content, chunkIndex) => {
      records.push({
        publicationId: publication.id,
        sourceKey: `${publication.id}:p${pageNumber}:c${chunkIndex}`,
        pubCode: publication.pub_code,
        sourceTitle: publication.title,
        taxYear: publication.tax_year,
        sectionHeading,
        pageNumber,
        chunkIndex,
        content,
        contentSha256: computeContentSha256(content),
        sourceUrl: publication.official_url,
      });
    });
  });

  return records;
}

function assertAllowedIrsPdfUrl(urlString: string): void {
  const parsed = new URL(urlString);
  if (parsed.protocol !== "https:" || parsed.hostname !== "www.irs.gov") {
    throw new Error(`Refusing non-IRS URL: ${urlString}`);
  }
  if (!parsed.pathname.toLowerCase().endsWith(".pdf")) {
    throw new Error(`Expected a .pdf URL, got: ${urlString}`);
  }
}

async function extractTextFromPdfUrl(url: string): Promise<string> {
  assertAllowedIrsPdfUrl(url);
  const res = await fetch(url, { signal: AbortSignal.timeout(PDF_FETCH_TIMEOUT_MS) });
  if (!res.ok) {
    throw new Error(`Failed to download ${url}: HTTP ${res.status}`);
  }
  const buffer = Buffer.from(await res.arrayBuffer());
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), "irs-pdf-"));
  const pdfPath = path.join(tmpDir, "source.pdf");
  try {
    await writeFile(pdfPath, buffer);
    const { stdout } = await execFileAsync("pdftotext", [pdfPath, "-"], {
      maxBuffer: 64 * 1024 * 1024,
    });
    return stdout;
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
}

function parseRequestedPubIds(argv: string[]): string[] | null {
  const arg = argv.find((item) => item.startsWith("--pub="));
  if (!arg) return null;
  const ids = arg
    .slice("--pub=".length)
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  return ids.length > 0 ? ids : null;
}

async function main(): Promise<void> {
  const requestedIds = parseRequestedPubIds(process.argv.slice(2));
  const pool = getNeonPool();

  try {
    const pubsRes = requestedIds
      ? await pool.query<PublicationRecord>(
          `SELECT id, pub_code, title, tax_year, official_url
           FROM public.publications
           WHERE id = ANY($1::text[])
           ORDER BY sort_order ASC`,
          [requestedIds],
        )
      : await pool.query<PublicationRecord>(
          `SELECT id, pub_code, title, tax_year, official_url
           FROM public.publications
           WHERE official_url ILIKE 'https://www.irs.gov/%.pdf'
           ORDER BY sort_order ASC`,
        );

    if (pubsRes.rows.length === 0) {
      console.error("No matching PDF publications found in public.publications.");
      process.exitCode = 1;
      return;
    }

    const today = new Date().toISOString().slice(0, 10);

    for (const pub of pubsRes.rows) {
      console.log(`Downloading and extracting ${pub.pub_code} (${pub.id}) from ${pub.official_url}...`);
      const rawText = await extractTextFromPdfUrl(pub.official_url);
      const chunks = chunkPdfPages(pub, rawText);
      if (chunks.length === 0) {
        throw new Error(`Extracted 0 chunks from ${pub.id} (${pub.official_url}).`);
      }

      const authorityTier = pub.pub_code.toUpperCase().startsWith("VTA ")
        ? "vita_alert"
        : "irs_publication";

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const UPSERT_BATCH = 100;
        for (let i = 0; i < chunks.length; i += UPSERT_BATCH) {
          const batch = chunks.slice(i, i + UPSERT_BATCH);
          await client.query(
            `INSERT INTO public.rag_chunks (
               publication_id, source_key, pub_code, source_title, tax_year,
               authority_tier, section_heading, page_number, chunk_index,
               content, content_sha256, source_url, verified_on
             )
             SELECT
               $1, t.source_key, $2, $3, $4, $5,
               t.section_heading, t.page_number, t.chunk_index,
               t.content, t.content_sha256, $6, $7::date
             FROM unnest(
               $8::text[], $9::text[], $10::int[], $11::int[], $12::text[], $13::text[]
             ) AS t(source_key, section_heading, page_number, chunk_index, content, content_sha256)
             ON CONFLICT (source_key) DO UPDATE SET
               publication_id = EXCLUDED.publication_id,
               pub_code = EXCLUDED.pub_code,
               source_title = EXCLUDED.source_title,
               tax_year = EXCLUDED.tax_year,
               authority_tier = EXCLUDED.authority_tier,
               section_heading = EXCLUDED.section_heading,
               page_number = EXCLUDED.page_number,
               chunk_index = EXCLUDED.chunk_index,
               content = EXCLUDED.content,
               content_sha256 = EXCLUDED.content_sha256,
               source_url = EXCLUDED.source_url,
               verified_on = EXCLUDED.verified_on,
               embedding = CASE
                 WHEN public.rag_chunks.content_sha256 = EXCLUDED.content_sha256
                   THEN public.rag_chunks.embedding
                 ELSE NULL
               END,
               embedding_model = CASE
                 WHEN public.rag_chunks.content_sha256 = EXCLUDED.content_sha256
                   THEN public.rag_chunks.embedding_model
                 ELSE NULL
               END,
               embedded_at = CASE
                 WHEN public.rag_chunks.content_sha256 = EXCLUDED.content_sha256
                   THEN public.rag_chunks.embedded_at
                 ELSE NULL
               END,
               updated_at = now()`,
            [
              pub.id,
              pub.pub_code,
              pub.title,
              pub.tax_year,
              authorityTier,
              pub.official_url,
              today,
              batch.map((c) => c.sourceKey),
              batch.map((c) => c.sectionHeading),
              batch.map((c) => c.pageNumber),
              batch.map((c) => c.chunkIndex),
              batch.map((c) => c.content),
              batch.map((c) => c.contentSha256),
            ],
          );
        }

        const keys = chunks.map((chunk) => chunk.sourceKey);
        const deleted = await client.query(
          `DELETE FROM public.rag_chunks
           WHERE publication_id = $1
             AND NOT (source_key = ANY($2::text[]))`,
          [pub.id, keys],
        );
        await client.query("COMMIT");
        console.log(
          `Ingested ${chunks.length} chunks for ${pub.pub_code} (${deleted.rowCount ?? 0} stale chunks removed).`,
        );
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    }
  } finally {
    await closeNeonPool();
  }
}

const isEntrypoint =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  main().catch((err) => {
    console.error("IRS PDF ingestion failed:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
}
