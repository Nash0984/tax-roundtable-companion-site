import { containsPersonalDetails } from "@/privacy/find-taxpayer-id-numbers";
import type { Correction } from "@/site-content/site-content-types";
import { makeCorrectionId } from "./corrections-sheet-layout";

// A member's report from the "Report a correction" form. It becomes a new row in
// Errata_Master with status Reported, hidden from the site until a moderator checks it.
// The form asks for no name and no email, and refuses text with personal details.

export interface CorrectionReport {
  publication: string;
  page: string;
  whatIsWrong: string;
  sourceLink: string;
}

export type ReportCheck = { kind: "ready"; correction: Correction } | { kind: "refused"; reason: "missing-details" | "personal-details" };

export function checkCorrectionReport(report: CorrectionReport, today: string, uniqueSuffix: string): ReportCheck {
  const publication = report.publication.trim().slice(0, 120);
  const page = report.page.trim().slice(0, 40);
  const whatIsWrong = report.whatIsWrong.trim().slice(0, 1500);
  const sourceLink = report.sourceLink.trim().slice(0, 500);
  if (!publication || !whatIsWrong) return { kind: "refused", reason: "missing-details" };
  if ([publication, page, whatIsWrong, sourceLink].some(containsPersonalDetails)) return { kind: "refused", reason: "personal-details" };

  return {
    kind: "ready",
    correction: {
      id: `${makeCorrectionId(publication, page)}-${uniqueSuffix}`,
      publication,
      page,
      alsoAffects: "",
      whatIsWrong,
      whatToDoInstead: "",
      relatedGuideSlug: "",
      status: "Reported",
      showOnSite: false,
      verifiedOn: "",
      primarySources: /^https:\/\//i.test(sourceLink) ? [{ label: "Link from the report", url: sourceLink }] : [],
      reportedBy: "Member form",
      reportedOn: today,
    },
  };
}
