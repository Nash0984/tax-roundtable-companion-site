import { NextResponse } from "next/server";
import { setCorrectionStatus } from "@/corrections/corrections-sheet-store";
import { syncCorrectionsToSite } from "@/corrections/sync-corrections-to-site";
import { todayInSiteTimeZone } from "@/dates/format-dates";
import { backToModeratorDesk, readFormText, requireModerator } from "@/moderators/moderator-requests";

// "Mark source checked" and "Mark verified": writes the status into Errata_Master, then syncs.
export async function POST(request: Request) {
  const moderator = await requireModerator(request);
  if (moderator instanceof NextResponse) return moderator;
  const form = await request.formData();
  const correctionId = readFormText(form, "correctionId", 160);
  const status = readFormText(form, "status", 40);
  if (!correctionId || (status !== "Source checked" && status !== "Verified")) return backToModeratorDesk(request, "action-failed");
  try {
    const found = await setCorrectionStatus(correctionId, status, todayInSiteTimeZone());
    if (!found) return backToModeratorDesk(request, "status-not-found");
    const sync = await syncCorrectionsToSite();
    return backToModeratorDesk(request, sync.succeeded ? "status-saved" : "sync-failed");
  } catch {
    return backToModeratorDesk(request, "action-failed");
  }
}
