import { readCorrectionStatus } from "@/site-content/read-stored-records";
import type { Correction, CorrectionSource } from "@/site-content/site-content-types";

// The corrections list lives in a Google Sheet tab named Errata_Master.
// Moderators edit it by hand. Row 1 holds these headers, in this order.
export const CORRECTIONS_SHEET_TAB = "Errata_Master";

export const CORRECTIONS_SHEET_HEADERS = [
  "Correction ID",
  "Publication",
  "Page",
  "Also affects",
  "What is wrong",
  "What to do instead",
  "Related guide",
  "Status",
  "Show on site",
  "Verified on",
  "Primary sources",
  "Reported by",
  "Reported on",
] as const;

export const CORRECTIONS_SHEET_DATA_RANGE = `${CORRECTIONS_SHEET_TAB}!A2:M`;
export const CORRECTIONS_SHEET_APPEND_RANGE = `${CORRECTIONS_SHEET_TAB}!A:M`;
export const STATUS_COLUMN_LETTER = "H";
export const VERIFIED_ON_COLUMN_LETTER = "J";

/** Makes an id that is safe as a Firestore document id. */
export function makeCorrectionId(publication: string, page: string): string {
  const slug = trimHyphens(trimHyphens(`${publication} ${page}`.toLowerCase().replace(/[^a-z0-9]+/g, "-")).slice(0, 80));
  return `correction-${slug || "untitled"}`;
}

/** Removes hyphens from both ends, without a regular expression that can backtrack. */
function trimHyphens(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && text[start] === "-") start += 1;
  while (end > start && text[end - 1] === "-") end -= 1;
  return text.slice(start, end);
}

/**
 * "Primary sources" holds one source per line, written as: Label | https://link
 * A line with only a link uses the link as its label. Lines without a web link are skipped.
 */
export function parsePrimarySources(cell: string): CorrectionSource[] {
  return cell
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [first, ...rest] = line.split("|").map((part) => part.trim());
      // With no "|", the line is only a link, and the link is its own label.
      const url = rest.length > 0 ? rest.join("|") : first;
      return { label: first, url };
    })
    .filter((source) => /^https:\/\//i.test(source.url));
}

export function formatPrimarySources(sources: CorrectionSource[]): string {
  return sources.map((source) => `${source.label} | ${source.url}`).join("\n");
}

const yes = (cell: string) => /^(yes|y|true)$/i.test(cell.trim());

/** Reads one sheet row. Empty rows return null. */
export function readCorrectionRow(row: readonly string[]): Correction | null {
  const cell = (index: number) => (row[index] ?? "").toString().trim();
  const publication = cell(1);
  const page = cell(2);
  if (!publication && !page && !cell(4)) return null;
  const verifiedOn = cell(9);
  return {
    id: cell(0) || makeCorrectionId(publication, page),
    publication,
    page,
    alsoAffects: cell(3),
    whatIsWrong: cell(4),
    whatToDoInstead: cell(5),
    relatedGuideSlug: cell(6),
    status: readCorrectionStatus(cell(7)),
    showOnSite: yes(cell(8)),
    verifiedOn: /^\d{4}-\d{2}-\d{2}$/.test(verifiedOn) ? verifiedOn : "",
    primarySources: parsePrimarySources(cell(10)),
    reportedBy: cell(11),
    reportedOn: cell(12),
  };
}

export function correctionToRow(correction: Correction): string[] {
  return [
    correction.id,
    correction.publication,
    correction.page,
    correction.alsoAffects,
    correction.whatIsWrong,
    correction.whatToDoInstead,
    correction.relatedGuideSlug,
    correction.status,
    correction.showOnSite ? "Yes" : "No",
    correction.verifiedOn,
    formatPrimarySources(correction.primarySources),
    correction.reportedBy,
    correction.reportedOn,
  ];
}

/** A row goes on the public site when a moderator verified it or chose to show it. */
export function belongsOnPublicSite(correction: Correction): boolean {
  return correction.status === "Verified" || correction.showOnSite;
}
