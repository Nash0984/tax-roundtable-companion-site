import { NextResponse } from "next/server";
import { backToModeratorDesk, readFormText, requireModerator } from "@/moderators/moderator-requests";
import { readFileTag } from "@/site-content/read-stored-records";
import { MAX_UPLOAD_BYTES, detectContentType, scanFileForPersonalDetails } from "@/shared-files/scan-file-for-personal-details";
import { saveScannedFile } from "@/shared-files/shared-file-storage";

// Upload a file: scan it for SSNs, ITINs and EINs first. Only a clear file is saved.
// A file that fails the scan is dropped from memory and never stored.
export async function POST(request: Request) {
  const moderator = await requireModerator(request);
  if (moderator instanceof NextResponse) return moderator;
  const declaredSize = Number(request.headers.get("content-length") ?? 0);
  if (declaredSize > MAX_UPLOAD_BYTES + 100_000) return backToModeratorDesk(request, "file-too-large");

  const form = await request.formData();
  const upload = form.get("file");
  const title = readFormText(form, "title", 120);
  if (!(upload instanceof File) || upload.size === 0 || !title) return backToModeratorDesk(request, "file-missing-details");
  if (upload.size > MAX_UPLOAD_BYTES) return backToModeratorDesk(request, "file-too-large");

  const bytes = new Uint8Array(await upload.arrayBuffer());
  const contentType = detectContentType(upload.name, bytes);
  const scan = await scanFileForPersonalDetails(bytes, contentType);
  if (scan.kind === "not-scannable") return backToModeratorDesk(request, "file-not-scannable");
  if (scan.kind === "found") return backToModeratorDesk(request, "file-has-pii");

  try {
    await saveScannedFile({ title, tag: readFileTag(readFormText(form, "tag", 40)), note: readFormText(form, "note", 80), bytes, contentType, scanSummary: scan.summary });
    return backToModeratorDesk(request, "file-uploaded");
  } catch {
    return backToModeratorDesk(request, "action-failed");
  }
}
