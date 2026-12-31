// The rules of the nightly source check, kept apart from downloading and SQL.

export const ALLOWED_HOSTS: readonly string[] = [
  "www.irs.gov",
  "apps.irs.gov",
  "www.govinfo.gov",
  "www.ecfr.gov",
  "www.federalregister.gov",
  "www.congress.gov",
  "www.courtlistener.com",
  "www.ready.gov",
  "www.dhs.gov",
  "www.ice.gov",
  "vpic.nhtsa.dot.gov",
  "linklearncertification.com",
];

/** Failed downloads in a row before a source is listed. */
const FAILURES_TO_LIST = 3;

const DOCUMENT_FIELDS = [
  "document_number",
  "title",
  "abstract",
  "dates",
  "effective_on",
  "correction_of",
  "corrections",
];

export function isAllowedSourceUrl(url: string): boolean {
  if (!URL.canParse(url)) return false;
  const { protocol, hostname, port } = new URL(url);
  return protocol === "https:" && port === "" && ALLOWED_HOSTS.includes(hostname);
}

export type DataService =
  | { kind: "ecfr"; title: number; part: string; section: string }
  | { kind: "document"; url: string };

/** eCFR and Federal Register web pages block automated requests, so their data services are read. */
export function dataService(url: string): DataService | null {
  if (!URL.canParse(url)) return null;
  const { hostname, pathname } = new URL(url);
  if (hostname === "www.ecfr.gov") {
    const match = /^\/current\/title-(\d+)\/(?:.*\/)?section-((\d+)\.[\w.-]+)$/.exec(pathname);
    return match ? { kind: "ecfr", title: Number(match[1]), part: match[3], section: match[2] } : null;
  }
  if (hostname === "www.federalregister.gov") {
    const match = /^\/documents\/\d{4}\/\d{2}\/\d{2}\/([\w-]+)\//.exec(pathname);
    if (!match) return null;
    const fields = DOCUMENT_FIELDS.map((field) => `fields[]=${field}`).join("&");
    return { kind: "document", url: `https://www.federalregister.gov/api/v1/documents/${match[1]}.json?${fields}` };
  }
  return null;
}

/** The words of a source, without the parts that change on every visit. */
export function normalizeSourceText(raw: string, kind: "html" | "text"): string {
  let text = raw;
  if (kind === "html") {
    text = text.replace(/<!--[\s\S]*?-->/g, " ");
    text = text.replace(/<(script|style|nav|header|footer)\b[\s\S]*?<\/\1\s*>/gi, " ");
    text = /<main\b[^>]*>([\s\S]*?)<\/main\s*>/i.exec(text)?.[1] ?? text;
    text = text
      .replace(/<[^>]*>/g, " ")
      .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&");
  }
  return text.replace(/\s+/g, " ").trim();
}

export function figureNumbers(valueText: string): string[] {
  return (valueText.match(/\d+(?:,\d{3})*(?:\.\d+)?/g) ?? []).filter(Boolean);
}

/** The numbers the text does not hold. 5,300 is not found inside 15,300. */
export function absentNumbers(text: string, numbers: string[]): string[] {
  return numbers.filter((number) => {
    const escaped = number.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return !new RegExp(`(?<!\\d[.,]?)${escaped}(?![.,]?\\d)`).test(text);
  });
}

export type SourceStatus = "ok" | "unreachable" | "too_large";

export interface SourceRow {
  content_sha256: string;
  last_checked_at: Date | null;
  last_status: SourceStatus;
  failures_in_a_row: number;
  changed_at: Date | null;
  /** Every "<tax number key>:<number>" looked for so far. */
  seen_figures: string[];
  /** Those absent when first looked for and not found since. */
  baseline_absent: string[];
  /** Those found before and absent now. */
  newly_absent: string[];
}

export type Seen =
  | { sha256: string; present: string[]; absent: string[] }
  | { failure: "unreachable" | "too_large" };

const NEW_ROW: SourceRow = {
  content_sha256: "",
  last_checked_at: null,
  last_status: "ok",
  failures_in_a_row: 0,
  changed_at: null,
  seen_figures: [],
  baseline_absent: [],
  newly_absent: [],
};

export function nextState(prev: SourceRow | null, seen: Seen, now: Date): SourceRow {
  const row = prev ?? NEW_ROW;
  if ("failure" in seen) {
    const failures = row.failures_in_a_row + 1;
    return {
      ...row,
      last_checked_at: now,
      failures_in_a_row: failures,
      last_status: failures >= FAILURES_TO_LIST ? seen.failure : row.last_status,
    };
  }
  const known = new Set(row.seen_figures);
  const first = (entry: string) => !known.has(entry);
  // A number found once is watched from then on, even if the first download lacked it.
  const found = new Set(seen.present);
  const baseline = [...row.baseline_absent.filter((entry) => !found.has(entry)), ...seen.absent.filter(first)];
  return {
    content_sha256: seen.sha256,
    last_checked_at: now,
    last_status: "ok",
    failures_in_a_row: 0,
    changed_at: row.content_sha256 && row.content_sha256 !== seen.sha256 ? now : row.changed_at,
    seen_figures: [...row.seen_figures, ...[...seen.present, ...seen.absent].filter(first)],
    baseline_absent: baseline,
    newly_absent: seen.absent.filter((entry) => !baseline.includes(entry)),
  };
}
