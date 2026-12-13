import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { containsPersonalDetails } from "./privacy/find-taxpayer-id-numbers.ts";
import { loadSamplePublicSiteContent } from "./site-content/sample-site-content.ts";
import { readSharedFile, readSiteLink } from "./site-content/read-stored-records.ts";
import { buildPassages } from "./assistant/passages.ts";
import { searchPassages } from "./assistant/search-passages.ts";
import { composeFromPassages } from "./assistant/compose-answer.ts";
import { checkAnswer } from "./assistant/check-answer.ts";

describe("privacy filter", () => {
  it("blocks SSNs, ITINs, EINs, emails, and phone numbers", () => {
    assert.equal(containsPersonalDetails("123-45-6789"), true);
    assert.equal(containsPersonalDetails("912-70-1234"), true);
    assert.equal(containsPersonalDetails("12-3456789"), true);
    assert.equal(containsPersonalDetails("client@example.org"), true);
    assert.equal(containsPersonalDetails("555-234-5678"), true);
  });

  it("allows tax years, dollar amounts, form numbers, and Pub pages", () => {
    assert.equal(containsPersonalDetails("2026 qualifying relative $5,300"), false);
    assert.equal(containsPersonalDetails("Pub 4012 C-3"), false);
    assert.equal(containsPersonalDetails("Form 1099-G and VTA 2027-01"), false);
  });
});

describe("sample site content validation", () => {
  it("loads verified HTTPS external publications and starter links with descriptions", () => {
    const content = loadSamplePublicSiteContent();
    assert.equal(content.guides.length, 2);
    assert.equal(content.corrections.length, 2);
    assert.equal(content.files.length, 6);
    assert.equal(content.links.length, 7);

    for (const file of content.files) {
      assert.ok(file.externalUrl?.startsWith("https://"), `Expected HTTPS URL for ${file.id}`);
    }
    for (const link of content.links) {
      assert.ok(link.url.startsWith("https://"), `Expected HTTPS URL for ${link.id}`);
      assert.ok(link.description.length > 0, `Expected description for ${link.id}`);
    }
    assert.ok(
      content.files.some((file) => file.id === "vta-2027-01" && file.externalUrl === "https://www.irs.gov/pub/irs-wi/vta-2027-01.pdf"),
      "VTA 2027-01 should be listed as a standalone external publication",
    );
  });

  it("drops non-HTTPS URLs from files and links", () => {
    const badLink = readSiteLink({ id: "bad", title: "Bad", kind: "starter-link", url: "javascript:alert(1)", description: "" });
    assert.equal(badLink?.url, "");

    const badFile = readSharedFile({ id: "bad-file", title: "Bad File", tag: "Evergreen", externalUrl: "http://example.com/a.pdf" });
    assert.equal(badFile?.externalUrl, undefined);
  });
});

describe("Ask the guides passage search", () => {
  it("answers qualifying-relative and educator questions with grounded citations and excludes unverified corrections", () => {
    const content = loadSamplePublicSiteContent();
    const passages = buildPassages(content);
    assert.ok(passages.length > 0);
    assert.equal(passages.some((p) => p.kind === "correction"), false);

    const qrRanked = searchPassages(passages, "qualifying relative gross income limit 2026", 5);
    const qrComposed = composeFromPassages(qrRanked);
    assert.ok(qrComposed, "Expected composed answer for qualifying relative query");
    assert.match(qrComposed.text, /\$5,300/);
    assert.equal(checkAnswer(qrComposed.text, qrComposed.used, ["qualifying relative gross income limit 2026"]).passed, true);

    const eduRanked = searchPassages(passages, "early childhood educator 900 hours Schedule A", 5);
    const eduComposed = composeFromPassages(eduRanked);
    assert.ok(eduComposed, "Expected composed answer for educator query");
    assert.match(eduComposed.text, /900 hours/);
    assert.equal(checkAnswer(eduComposed.text, eduComposed.used, ["early childhood educator 900 hours Schedule A"]).passed, true);

    const emptyRanked = searchPassages(passages, "cryptocurrency staking wash sale", 5);
    assert.equal(composeFromPassages(emptyRanked), null);
  });
});
