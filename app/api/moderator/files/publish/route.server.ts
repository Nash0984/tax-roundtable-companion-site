import { NextResponse } from "next/server";
import { backToModeratorDesk, readFormText, requireModerator } from "@/moderators/moderator-requests";
import { publishSharedFile } from "@/shared-files/shared-file-storage";

export async function POST(request: Request) {
  const moderator = await requireModerator(request);
  if (moderator instanceof NextResponse) return moderator;
  const fileId = readFormText(await request.formData(), "fileId", 120);
  const done = fileId ? await publishSharedFile(fileId).catch(() => false) : false;
  return backToModeratorDesk(request, done ? "file-published" : "action-failed");
}
