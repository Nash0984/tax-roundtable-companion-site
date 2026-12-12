import { NextResponse } from "next/server";
import { syncCorrectionsToSite } from "@/corrections/sync-corrections-to-site";
import { backToModeratorDesk, requireModerator } from "@/moderators/moderator-requests";

// "Sync now" on the moderator desk.
export async function POST(request: Request) {
  const moderator = await requireModerator(request);
  if (moderator instanceof NextResponse) return moderator;
  const result = await syncCorrectionsToSite().catch(() => ({ succeeded: false }));
  return backToModeratorDesk(request, result.succeeded ? "sync-done" : "sync-failed");
}
