import { looksLikeTaxpayerIdNumber } from "@/privacy/find-taxpayer-id-numbers";

// The PII (personally identifiable information) scan for uploaded files.
// A file is saved only when the scan can read its text and finds no SSN, ITIN or EIN.
// Files the scan cannot read (images, scanned PDFs, Word files) are refused, because an
// unreadable file cannot be checked.

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export type FileScanResult =
  | { kind: "clear"; summary: string }
  | { kind: "found"; page: number | null }
  | { kind: "not-scannable" };

const TEXT_TYPES = new Set(["text/plain", "text/csv", "text/markdown"]);

export function scanPagesOfText(pages: string[]): FileScanResult {
  const readableCharacters = pages.join("").replace(/\s/g, "").length;
  if (readableCharacters < 20) return { kind: "not-scannable" };
  const pageWithId = pages.findIndex((pageText) => looksLikeTaxpayerIdNumber(pageText));
  if (pageWithId >= 0) return { kind: "found", page: pages.length > 1 ? pageWithId + 1 : null };
  return { kind: "clear", summary: `PII scan found no SSN, ITIN or EIN in ${pages.length} ${pages.length === 1 ? "page" : "pages"}.` };
}

export async function scanFileForPersonalDetails(bytes: Uint8Array, contentType: string): Promise<FileScanResult> {
  if (TEXT_TYPES.has(contentType)) {
    return scanPagesOfText([new TextDecoder("utf-8", { fatal: false }).decode(bytes)]);
  }
  if (contentType === "application/pdf") {
    try {
      const { extractText } = await import("unpdf");
      const { text } = await extractText(new Uint8Array(bytes), { mergePages: false });
      return scanPagesOfText(text);
    } catch {
      return { kind: "not-scannable" };
    }
  }
  return { kind: "not-scannable" };
}

/** The content type, judged from the file's own first bytes and its name, not the browser's label. */
export function detectContentType(fileName: string, bytes: Uint8Array): string {
  const startsWithPdfMark = bytes.length > 4 && String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-";
  if (startsWithPdfMark) return "application/pdf";
  const extension = fileName.toLowerCase().split(".").pop() ?? "";
  const looksLikeText = !bytes.slice(0, 4096).includes(0);
  if (!looksLikeText) return "application/octet-stream";
  if (extension === "csv") return "text/csv";
  if (extension === "md") return "text/markdown";
  if (extension === "txt") return "text/plain";
  return "application/octet-stream";
}
