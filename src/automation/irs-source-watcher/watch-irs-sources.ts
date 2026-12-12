import { createHash } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { COLLECTIONS, getDatabase } from "@/google-cloud/firestore-database";
import { removeHtmlElements } from "@/text/remove-html-elements";

// The IRS source watcher job. It checks each IRS page that guides cite, stores a content
// fingerprint in "sourceChecks", and flags every guide that cites a changed source for review.

/** Always watched, even before a guide cites them. */
export const ALWAYS_WATCHED_SOURCES = [
  "https://www.irs.gov/pub/irs-pdf/p4012.pdf",
  "https://www.irs.gov/pub/irs-pdf/p4491.pdf",
  "https://www.irs.gov/individuals/quality-and-tax-alerts-for-irs-volunteer-programs",
];

/**
 * A fingerprint of what a reader sees. For web pages, tags, scripts and spacing are removed
 * first, so a changed tracking script does not count as a change. PDFs use their bytes.
 */
export function fingerprintContent(bytes: Uint8Array, contentType: string): string {
  const hash = createHash("sha256");
  if (contentType.includes("html")) {
    const text = removeHtmlElements(new TextDecoder().decode(bytes), ["script", "style", "noscript"])
      .replace(/<[^<>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    hash.update(text);
  } else {
    hash.update(bytes);
  }
  return hash.digest("hex");
}

/**
 * Guides cite government pages, so the watcher only opens https addresses on a .gov site,
 * or on a jurisdiction's own state.XX.us site (some revenue departments, such as
 * revenue.state.mn.us, still use one), with no port or user name. This keeps a mistyped or
 * planted source from making the job call an internal or unrelated address.
 */
export function isWatchableSource(address: string): boolean {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return false;
  }
  return url.protocol === "https:" && !url.port && !url.username && !url.password && isGovernmentHost(url.hostname);
}

function isGovernmentHost(hostname: string): boolean {
  if (hostname.endsWith(".gov")) return true;
  // name.state.XX.us, where XX is a two-letter postal code.
  const labels = hostname.split(".");
  return labels.length >= 4 && labels.at(-1) === "us" && labels.at(-3) === "state" && /^[a-z]{2}$/.test(labels.at(-2) ?? "");
}

const MAX_REDIRECTS = 5;

/** Fetches a government page, following a redirect only when it leads to another watchable address. */
export async function fetchGovernmentPage(address: string, fetchImpl: typeof fetch = fetch): Promise<Response> {
  let current = address;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    if (!isWatchableSource(current)) throw new Error("The address is not a watched government page.");
    const response = await fetchImpl(current, {
      headers: { "User-Agent": "RoundtableCompanionSite-SourceWatcher/1.0", Accept: "text/html,application/pdf;q=0.9,*/*;q=0.8" },
      redirect: "manual",
      signal: AbortSignal.timeout(60_000),
    });
    const location = response.headers.get("location");
    if (response.status < 300 || response.status >= 400 || !location) return response;
    current = new URL(location, current).toString();
  }
  throw new Error("Too many redirects.");
}

export const sourceCheckId = (url: string) => createHash("sha256").update(url).digest("hex").slice(0, 32);

export interface SourceWatchSummary {
  sourcesChecked: number;
  sourcesChanged: number;
  sourcesFailed: number;
  guidesFlagged: number;
}

export async function watchIrsSources(fetchImpl: typeof fetch = fetch, now = new Date()): Promise<SourceWatchSummary> {
  const database = getDatabase();
  const guides = await database.collection(COLLECTIONS.guides).get();
  const citedBy = new Map<string, string[]>();
  for (const url of ALWAYS_WATCHED_SOURCES) citedBy.set(url, []);
  for (const guide of guides.docs) {
    const sources = (guide.get("sources") ?? []) as { url?: unknown }[];
    for (const source of sources) {
      if (typeof source.url !== "string" || !isWatchableSource(source.url)) continue;
      citedBy.set(source.url, [...(citedBy.get(source.url) ?? []), guide.id]);
    }
  }

  const summary: SourceWatchSummary = { sourcesChecked: 0, sourcesChanged: 0, sourcesFailed: 0, guidesFlagged: 0 };
  for (const [url, guideIds] of citedBy) {
    const record = database.collection(COLLECTIONS.sourceChecks).doc(sourceCheckId(url));
    const previous = (await record.get()).data();
    try {
      const response = await fetchGovernmentPage(url, fetchImpl);
      if (!response.ok) throw new Error(`Status ${response.status}`);
      const fingerprint = fingerprintContent(new Uint8Array(await response.arrayBuffer()), response.headers.get("content-type") ?? "");
      const changed = typeof previous?.fingerprint === "string" && previous.fingerprint !== fingerprint;
      summary.sourcesChecked += 1;
      await record.set(
        {
          url,
          fingerprint,
          lastCheckedAt: now.toISOString(),
          lastCheckSucceeded: true,
          ...(changed || !previous ? { lastChangedAt: now.toISOString() } : {}),
          citedByGuides: guideIds,
        },
        { merge: true },
      );
      if (changed) {
        summary.sourcesChanged += 1;
        for (const guideId of guideIds) {
          await database.collection(COLLECTIONS.guides).doc(guideId).update({ sourceChangedUrls: FieldValue.arrayUnion(url) });
          summary.guidesFlagged += 1;
        }
      }
    } catch (error) {
      summary.sourcesFailed += 1;
      await record.set({ url, lastCheckedAt: now.toISOString(), lastCheckSucceeded: false, citedByGuides: guideIds }, { merge: true });
      console.error(`Could not check ${url}.`, error instanceof Error ? error.message : "Unknown error");
    }
  }
  return summary;
}
