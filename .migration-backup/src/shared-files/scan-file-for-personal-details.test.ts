import { describe, expect, it } from "vitest";
import { detectContentType, scanFileForPersonalDetails, scanPagesOfText } from "./scan-file-for-personal-details";

const encode = (text: string) => new TextEncoder().encode(text);

describe("the PII scan for uploaded files", () => {
  it("clears a checklist with no taxpayer id numbers", async () => {
    const result = await scanFileForPersonalDetails(encode("Site opening checklist: printers, Form 13614-C, Pub 4012 tabs."), "text/plain");
    expect(result.kind).toBe("clear");
  });

  it("names the page with a possible SSN", () => {
    expect(scanPagesOfText(["Intake form example page one, nothing here.", "Client SSN 123-45-6789 on page two."])).toEqual({ kind: "found", page: 2 });
  });

  it("refuses files it cannot read", async () => {
    expect(scanPagesOfText([" ", ""])).toEqual({ kind: "not-scannable" });
    expect(await scanFileForPersonalDetails(new Uint8Array([0, 1, 2]), "application/octet-stream")).toEqual({ kind: "not-scannable" });
    expect(await scanFileForPersonalDetails(encode("%PDF-1.7 broken file"), "application/pdf")).toEqual({ kind: "not-scannable" });
  });

  it("judges the type from the file itself", () => {
    expect(detectContentType("notes.pdf", encode("%PDF-1.7"))).toBe("application/pdf");
    expect(detectContentType("notes.txt", encode("plain words"))).toBe("text/plain");
    expect(detectContentType("photo.txt", new Uint8Array([255, 0, 1]))).toBe("application/octet-stream");
    expect(detectContentType("letter.docx", encode("PK zip"))).toBe("application/octet-stream");
  });
});
