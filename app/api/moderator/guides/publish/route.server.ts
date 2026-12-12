import { NextResponse } from "next/server";
import { setGuidePublished } from "@/guides/guide-publishing";
import { backToModeratorDesk, readFormText, requireModerator } from "@/moderators/moderator-requests";

export async function POST(request: Request) {
  const moderator = await requireModerator(request);
  if (moderator instanceof NextResponse) return moderator;
  const form = await request.formData();
  const slug = readFormText(form, "slug", 120);
  const action = readFormText(form, "action", 20);
  if (!slug || (action !== "publish" && action !== "unpublish")) return backToModeratorDesk(request, "action-failed");
  const result = await setGuidePublished(slug, action === "publish").catch(() => "action-failed" as const);
  return backToModeratorDesk(request, result);
}
