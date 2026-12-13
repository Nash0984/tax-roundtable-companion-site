import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { openPublishedFile } from "@/shared-files/shared-file-storage";

// Streams a published, PII-clear file from the private Cloud Storage bucket.
export async function GET(_request: Request, { params }: { params: Promise<{ fileId: string }> }) {
  const { fileId } = await params;
  if (!/^[a-z0-9-]{1,80}$/.test(fileId)) return new NextResponse("File not found.", { status: 404 });
  const file = await openPublishedFile(fileId).catch(() => null);
  if (!file) return new NextResponse("File not found.", { status: 404 });
  return new NextResponse(Readable.toWeb(file.stream) as ReadableStream, {
    headers: {
      "Content-Type": file.contentType,
      "Content-Disposition": `attachment; filename="${file.fileName}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=300",
    },
  });
}
