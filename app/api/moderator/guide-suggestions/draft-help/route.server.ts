import { NextResponse } from "next/server";
import { COLLECTIONS, getDatabase } from "@/google-cloud/firestore-database";
import { backToModeratorDesk, readFormText, requireModerator } from "@/moderators/moderator-requests";
import { readGuideSuggestion } from "@/site-content/read-stored-records";
import { draftGuideOutline } from "@/workers-ai/draft-guide-outline";

// "Get a draft outline": asks Workers AI for an outline. It stays on the moderator desk
// (admin-only) until a moderator writes the guide from IRS sources.
export async function POST(request: Request) {
  const moderator = await requireModerator(request);
  if (moderator instanceof NextResponse) return moderator;
  const suggestionId = readFormText(await request.formData(), "suggestionId", 120);
  const reference = getDatabase().collection(COLLECTIONS.guideSuggestions).doc(suggestionId || "-");
  const suggestion = readGuideSuggestion((await reference.get()).data() ?? {}, reference.id);
  if (!suggestionId || !suggestion) return backToModeratorDesk("action-failed");
  try {
    const outline = await draftGuideOutline(suggestion);
    if (!outline) return backToModeratorDesk("outline-failed");
    await reference.update({ draftOutline: outline });
    return backToModeratorDesk("outline-saved");
  } catch {
    return backToModeratorDesk("outline-failed");
  }
}
