import { makeCorrectionId } from "@/corrections/corrections-sheet-layout";
import { appendCorrectionRow, readAllCorrectionRows } from "@/corrections/corrections-sheet-store";
import type { Correction } from "@/site-content/site-content-types";

// When a message seems to report an error in an IRS publication, the topic reader adds a
// "Reported" row to Errata_Master with the publication and page only. The row stays off the
// site until a moderator checks it. No words from the message go into the row.

export function buildFlaggedCorrection(publication: string, page: string, today: string, uniqueSuffix: string): Correction {
  return {
    id: `${makeCorrectionId(publication, page)}-${uniqueSuffix}`,
    publication,
    page,
    alsoAffects: "",
    whatIsWrong: "",
    whatToDoInstead: "",
    relatedGuideSlug: "",
    status: "Reported",
    showOnSite: false,
    verifiedOn: "",
    primarySources: [],
    reportedBy: "Topic reader",
    reportedOn: today,
  };
}

const samePlace = (a: { publication: string; page: string }, b: { publication: string; page: string }) =>
  a.publication.toLowerCase().replace(/\s/g, "") === b.publication.toLowerCase().replace(/\s/g, "") &&
  a.page.toLowerCase().replace(/[\s.]/g, "").replace(/^p/, "") === b.page.toLowerCase().replace(/[\s.]/g, "").replace(/^p/, "");

/** Keeps one open row per publication and page, so a busy thread does not add many rows. */
export class CorrectionFlagger {
  private known: Correction[] | null = null;

  constructor(
    private readonly readRows: () => Promise<Correction[]> = readAllCorrectionRows,
    private readonly appendRow: (correction: Correction) => Promise<void> = appendCorrectionRow,
  ) {}

  async flag(publication: string, page: string, today: string, uniqueSuffix: string): Promise<boolean> {
    this.known ??= await this.readRows();
    if (this.known.some((row) => row.status !== "Verified" && samePlace(row, { publication, page }))) return false;
    const correction = buildFlaggedCorrection(publication, page, today, uniqueSuffix);
    await this.appendRow(correction);
    this.known.push(correction);
    return true;
  }
}
