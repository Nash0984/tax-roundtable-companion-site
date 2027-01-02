import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { LiveCorrection, LiveGuide, TaxParameterRecord } from "@/lib/site-data";
import { redactAndExtractNotice } from "./client-redactor";
import { buildGuideRevisionHistory, matchGuideParameters } from "./living-manual";
import { annotateStatutoryTerms, STATUTORY_TERMS } from "./statutory-terms";

describe("statutory-terms", () => {
  it("annotates only the first occurrence per paragraph and keeps valid HTTPS links", () => {
    for (const entry of STATUTORY_TERMS) {
      assert.ok(entry.url.startsWith("https://"), `Expected HTTPS URL for ${entry.term}`);
    }
    const segs = annotateStatutoryTerms(
      "Check MAGI and EITC first. Later, recheck EITC against AGI before finalizing Form 1040-NR.",
    );
    const terms = segs.filter((s) => s.kind === "term").map((s) => s.entry.term);
    assert.deepEqual(terms, ["MAGI", "EITC", "AGI", "Form 1040-NR"]);
  });

  it("avoids false lowercase hits for short acronyms", () => {
    const segs = annotateStatutoryTerms("Please check if eitc or agi applies, or if it is magic.");
    assert.equal(segs.filter((s) => s.kind === "term").length, 0);
  });
});

describe("client-redactor", () => {
  it("strips taxpayer IDs, emails, phones, addresses, bank numbers, and labeled names locally", () => {
    const sample = [
      "Taxpayer Name: Jane Example",
      "SSN: 123-45-6789",
      "EIN: 12-3456789",
      "Email: jane@example.com",
      "Phone: (555) 234-5678",
      "Address: 123 Maple Street",
      "Routing number: 123456789",
      "Notice: CP3219A",
      "Reject: F8962-070",
      "Tax Year: 2025",
      "Filing status: Single",
      "Wages: $34,500",
      "Deficiency: $2,400",
    ].join("\n");

    const report = redactAndExtractNotice(sample);
    assert.ok(!report.redactedText.includes("123-45-6789"));
    assert.ok(!report.redactedText.includes("12-3456789"));
    assert.ok(!report.redactedText.includes("jane@example.com"));
    assert.ok(!report.redactedText.includes("234-5678"));
    assert.ok(!report.redactedText.includes("123 Maple Street"));
    assert.ok(!report.redactedText.includes("123456789"));
    assert.ok(!report.redactedText.includes("Jane Example"));
    assert.equal(report.redactions.taxpayerIds, 2);
    assert.equal(report.redactions.emails, 1);
    assert.equal(report.redactions.phones, 1);
    assert.equal(report.redactions.addresses, 1);
    assert.equal(report.redactions.bankNumbers, 1);
    assert.equal(report.redactions.labeledNames, 1);
    assert.deepEqual(report.detectedNoticeCodes, ["CP3219A"]);
    assert.deepEqual(report.detectedRejectCodes, ["F8962-070"]);
    assert.equal(report.detectedTaxYear, 2025);
    assert.equal(report.extractedFacts.filingStatus, "single");
    assert.equal(report.extractedFacts.earnedIncome, 34500);
    assert.equal(report.extractedFacts.deficiencyAmount, 2400);
  });
});

describe("living-manual trajectory and revision diff history", () => {
  it("builds multi-year yearlyHistory trajectories and chronological revision ledger", () => {
    const guide: LiveGuide = {
      slug: "eitc-guide",
      title: "EITC Guide",
      topicArea: "credits-and-deductions",
      taxYear: 2026,
      status: "published",
      summary: "Review EITC investment income limit.",
      shortAnswer: "Use current year limit.",
      scope: "VITA Advanced",
      sourceLine: "IRS Pub. 596",
      atYourSite: "Check Box 6.",
      sections: [],
      sources: [],
      references: ["Pub. 596"],
      starterSets: [],
      keywords: ["eitc", "investment income"],
      lastReviewedOn: "2026-01-15",
      nextReviewOn: "2026-12-01",
      reviewDue: false,
      sourceChangedUrls: ["https://www.irs.gov/publications/p596"],
      helpful: { yes: 5, no: 0 },
    };

    const params: TaxParameterRecord[] = [2024, 2025, 2026].map((yr, idx) => ({
      id: `p-${yr}`,
      parameterKey: "eitc_investment_income_limit",
      label: "EITC investment income limit",
      jurisdiction: "federal",
      taxYear: yr,
      effectiveFrom: `${yr}-01-01`,
      effectiveTo: null,
      valueType: "currency",
      valueNumeric: 11600 + idx * 300,
      valueText: `$${(11600 + idx * 300).toLocaleString("en-US")}`,
      unit: "dollars",
      authorityCitation: "IRS Pub. 596",
      authorityUrl: "https://www.irs.gov/publications/p596",
      status: "active",
      verifiedOn: `${yr}-01-05`,
      notes: "",
      topic: "EITC",
      sortOrder: 1,
    }));

    const matched = matchGuideParameters(guide, params);
    assert.equal(matched[0]?.yearlyHistory.length, 3);
    assert.deepEqual(
      matched[0]?.yearlyHistory.map((h) => h.taxYear),
      [2024, 2025, 2026],
    );

    const corrections: LiveCorrection[] = [
      {
        id: "corr-1",
        publication: "Pub. 596",
        page: "14",
        alsoAffects: "",
        whatIsWrong: "Old cap printed.",
        whatToDoInstead: "Use TY 2026 cap.",
        relatedGuideSlug: "eitc-guide",
        status: "Verified",
        showOnSite: true,
        verifiedOn: "2026-02-10",
        primarySources: [{ label: "Pub. 596", url: "https://www.irs.gov/publications/p596" }],
        reportedBy: "Mod",
        reportedOn: "2026-02-01",
        taxYear: 2026,
      },
    ];

    const history = buildGuideRevisionHistory(guide, corrections);
    assert.equal(history.length, 3);
    assert.equal(history[0]?.kind, "correction");
    assert.equal(history[0]?.beforeText, "Old cap printed.");
    assert.equal(history[0]?.afterText, "Use TY 2026 cap.");
  });
});
