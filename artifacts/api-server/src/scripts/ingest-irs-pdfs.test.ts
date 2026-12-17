import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { chunkPdfPages, computeContentSha256, type PublicationRecord } from "./ingest-irs-pdfs";

const SAMPLE_PUB: PublicationRecord = {
  id: "pub-17-2025",
  pub_code: "Pub 17",
  title: "Pub. 17 — Your Federal Income Tax (For Individuals)",
  tax_year: 2025,
  official_url: "https://www.irs.gov/pub/irs-pdf/p17.pdf",
};

describe("chunkPdfPages", () => {
  it("splits form-feed pages, skips blank pages, and produces valid source keys and hashes", () => {
    const page1 = "Chapter 10 Standard Deduction\n" + "Standard deduction rules apply to individual filers. ".repeat(30);
    const page2 = "   \n12\n";
    const page3 = "Filing Status\nHead of household requires paying more than half the cost of keeping up a home for the year.";

    const chunks = chunkPdfPages(SAMPLE_PUB, `${page1}\f${page2}\f${page3}`);

    assert.ok(chunks.length >= 3, "expected multi-chunk page 1 plus page 3");
    assert.equal(chunks[0]?.sourceKey, "pub-17-2025:p1:c0");
    assert.equal(chunks[0]?.pageNumber, 1);
    assert.equal(chunks[0]?.sectionHeading, "Chapter 10 Standard Deduction");
    assert.match(chunks[0]!.contentSha256, /^[0-9a-f]{64}$/);
    assert.equal(chunks[0]?.contentSha256, computeContentSha256(chunks[0]!.content));

    const page2Chunks = chunks.filter((chunk) => chunk.pageNumber === 2);
    assert.equal(page2Chunks.length, 0, "blank/short page 2 should be skipped");

    const page3Chunks = chunks.filter((chunk) => chunk.pageNumber === 3);
    assert.equal(page3Chunks.length, 1);
    assert.equal(page3Chunks[0]?.sourceKey, "pub-17-2025:p3:c0");
    assert.equal(page3Chunks[0]?.sectionHeading, "Filing Status");
  });
});
