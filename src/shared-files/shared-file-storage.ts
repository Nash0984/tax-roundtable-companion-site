import { randomUUID } from "node:crypto";
import { Storage } from "@google-cloud/storage";
import { FieldValue } from "firebase-admin/firestore";
import { requireEnvironmentValue } from "@/google-cloud/google-api-clients";
import { COLLECTIONS, getDatabase } from "@/google-cloud/firestore-database";
import type { SharedFileTag } from "@/site-content/site-content-types";

// Shared files live in a private Cloud Storage bucket. The bucket is never public:
// the site streams a file only when its Firestore record says it is published and clear.

let storage: Storage | undefined;
function bucket() {
  storage ??= new Storage();
  return storage.bucket(requireEnvironmentValue("SHARED_FILES_BUCKET"));
}

const FILE_EXTENSIONS: Record<string, string> = { "application/pdf": "pdf", "text/csv": "csv", "text/markdown": "md" };

export function slugForFile(title: string): string {
  const slug = trimHyphens(trimHyphens(title.toLowerCase().replace(/[^a-z0-9]+/g, "-")).slice(0, 60));
  return `${slug || "file"}-${randomUUID().slice(0, 8)}`;
}

/** Removes hyphens from both ends, without a regular expression that can backtrack. */
function trimHyphens(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && text[start] === "-") start += 1;
  while (end > start && text[end - 1] === "-") end -= 1;
  return text.slice(start, end);
}

export async function saveScannedFile(input: {
  title: string;
  tag: SharedFileTag;
  note: string;
  bytes: Uint8Array;
  contentType: string;
  scanSummary: string;
}): Promise<string> {
  const id = slugForFile(input.title);
  const extension = FILE_EXTENSIONS[input.contentType] ?? "txt";
  const storagePath = `shared-files/${id}.${extension}`;
  await bucket().file(storagePath).save(Buffer.from(input.bytes), { contentType: input.contentType, resumable: false });
  await getDatabase().collection(COLLECTIONS.files).doc(id).set({
    kind: "file",
    title: input.title,
    tag: input.tag,
    note: input.note,
    storagePath,
    contentType: input.contentType,
    sizeBytes: input.bytes.byteLength,
    piiScan: "clear",
    piiScanResult: input.scanSummary,
    published: false,
    uploadedAt: FieldValue.serverTimestamp(),
  });
  return id;
}

export async function publishSharedFile(fileId: string): Promise<boolean> {
  const reference = getDatabase().collection(COLLECTIONS.files).doc(fileId);
  const snapshot = await reference.get();
  if (!snapshot.exists || snapshot.get("piiScan") !== "clear") return false;
  await reference.update({ published: true, publishedAt: FieldValue.serverTimestamp() });
  return true;
}

/** Opens a published, PII-clear file for download, or returns null. */
export async function openPublishedFile(fileId: string) {
  const snapshot = await getDatabase().collection(COLLECTIONS.files).doc(fileId).get();
  const data = snapshot.data();
  if (!data || data.published !== true || data.piiScan !== "clear" || typeof data.storagePath !== "string") return null;
  const file = bucket().file(data.storagePath);
  const extension = data.storagePath.split(".").pop() ?? "bin";
  return {
    stream: file.createReadStream(),
    contentType: typeof data.contentType === "string" ? data.contentType : "application/octet-stream",
    fileName: `${fileId}.${extension}`,
  };
}
