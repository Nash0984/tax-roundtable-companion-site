import { NextResponse } from "next/server";
import { markGuideReviewed } from "@/guides/guide-publishing";
import { backToModeratorDesk, readFormText, requireModerator } from "@/moderators/moderator-requests";

export async function POST(request: Request) {
  const moderator = await requireModerator(request);
  if (moderator instanceof NextResponse) return moderator;
  const slug = readFormText(await request.formData(), "slug", 120);
  const done = slug ? await markGuideReviewed(slug).catch(() => false) : false;
  return backToModeratorDesk(request, done ? "guide-reviewed" : "action-failed");
}
