import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { appendCorrectionRow } from "@/corrections/corrections-sheet-store";
import { checkCorrectionReport, type CorrectionReport } from "@/corrections/report-correction";
import { todayInSiteTimeZone } from "@/dates/format-dates";
import { readFormFields } from "@/page-requests/read-json-body";
import { correctionReportLimiter, senderAddress } from "@/page-requests/limit-requests";
import { comesFromThisSite, redirectToSitePage } from "@/moderators/moderator-requests";
import { usesSampleContent } from "@/site-content/load-site-content";

// "Report a correction" on /errata/. Adds a hidden "Reported" row to Errata_Master.
// Works with JavaScript (JSON answer) and without it (redirect back to the page).
const REPORT_STATUS = { sent: 200, "not-sent": 503, "too-many": 429, "personal-details": 400, "missing-details": 400 } as const;

export async function POST(request: Request) {
  if (!comesFromThisSite(request)) return new NextResponse(null, { status: 403 });
  if (usesSampleContent()) return new NextResponse("This copy of the site uses sample content and saves nothing.", { status: 409 });
  const wantsJson = (request.headers.get("content-type") ?? "").includes("application/json");
  const read = await readFormFields(request);
  if (read === "too-large") return new NextResponse("This report is too long to send.", { status: 413 });
  const fields = read;
  const field = (name: string) => (typeof fields[name] === "string" ? (fields[name] as string) : "");

  const respond = (result: keyof typeof REPORT_STATUS) =>
    wantsJson
      ? NextResponse.json({ result }, { status: REPORT_STATUS[result] })
      : redirectToSitePage(`/errata/?report=${result}#report-correction`);

  if (!correctionReportLimiter.allow(senderAddress(request))) return respond("too-many");

  // A filled-in hidden "website" box means a robot sent the form. Say thanks and drop it.
  if (field("website")) return respond("sent");

  const report: CorrectionReport = { publication: field("publication"), page: field("page"), whatIsWrong: field("whatIsWrong"), sourceLink: field("sourceLink") };
  const check = checkCorrectionReport(report, todayInSiteTimeZone(), randomUUID().slice(0, 8));
  if (check.kind === "refused") return respond(check.reason);
  try {
    await appendCorrectionRow(check.correction);
    return respond("sent");
  } catch (error) {
    console.error("A correction report could not be added to the sheet.", error instanceof Error ? error.message : "Unknown error");
    return respond("not-sent");
  }
}
