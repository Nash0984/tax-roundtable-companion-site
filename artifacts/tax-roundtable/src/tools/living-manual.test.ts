import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { LiveCorrection, LiveGuide, TaxParameterRecord } from "@/lib/site-data";
import {
  extractPublicationTokens,
  matchGuideCorrections,
  matchGuideParameters,
  suggestSimulatorRuleForGuide,
} from "./living-manual";

const baseGuide: LiveGuide = {
  slug: "eitc-itin-and-qualifying-child-rules",
  title: "EITC qualifying child and SSN rules",
  topicArea: "credits-and-deductions",
  taxYear: 2025,
  status: "published",
  summary: "How to verify Earned Income Tax Credit eligibility and Pub. 4012 worksheets.",
  shortAnswer: "Both spouses and every qualifying child claimed for EITC need an SSN issued before the due date.",
  scope: "VITA / TCE Advanced",
  sourceLine: "IRS Pub. 4012 Tab I; IRS Pub. 596",
  atYourSite: "Check Social Security cards during intake review.",
  sections: [
    {
      heading: "Income limits and investment income cap",
      blocks: [
        {
          kind: "paragraph",
          text: "Review the EITC maximum credit and investment income limit before certifying.",
        },
      ],
    },
  ],
  sources: [
    {
      label: "IRS Publication 596",
      url: "https://www.irs.gov/publications/p596",
      why: "Statutory EITC rules and income tables.",
    },
  ],
  references: ["Pub. 4012 Tab I", "Pub. 596"],
  starterSets: ["new-volunteer"],
  keywords: ["eitc", "earned income credit", "ssn", "qualifying child"],
  lastReviewedOn: "2026-01-15",
  nextReviewOn: "2026-12-01",
  reviewDue: false,
  sourceChangedUrls: [],
  helpful: { yes: 12, no: 0 },
};

describe("living-manual helpers", () => {
  it("normalizes publication, form, and notice tokens across formats", () => {
    const tokens = extractPublicationTokens("See Publication 4012, Pub 596, Form 8862, and Schedule 1-A.");
    assert.deepEqual(tokens, ["pub 4012", "pub 596", "form 8862", "schedule 1-a"]);
  });

  it("matches corrections by slug or overlapping publication citation", () => {
    const corrections: LiveCorrection[] = [
      {
        id: "c1",
        publication: "Pub. 596, p. 14",
        page: "14",
        alsoAffects: "Pub. 4012 Tab I",
        whatIsWrong: "Worksheet line 4 omits investment income check.",
        whatToDoInstead: "Verify Box 6 against the current year investment cap.",
        relatedGuideSlug: "",
        status: "Verified",
        showOnSite: true,
        verifiedOn: "2026-02-01",
        primarySources: [{ label: "IRS Pub. 596", url: "https://www.irs.gov/publications/p596" }],
        reportedBy: "Moderator",
        reportedOn: "2026-01-20",
        taxYear: 2025,
      },
      {
        id: "c2",
        publication: "Pub. 970, p. 20",
        page: "20",
        alsoAffects: "",
        whatIsWrong: "Unrelated education table typo.",
        whatToDoInstead: "Use Form 8863 instructions.",
        relatedGuideSlug: "",
        status: "Verified",
        showOnSite: true,
        verifiedOn: "2026-02-01",
        primarySources: [],
        reportedBy: "Moderator",
        reportedOn: "2026-01-20",
        taxYear: 2025,
      },
    ];

    const matched = matchGuideCorrections(baseGuide, corrections);
    assert.equal(matched.length, 1);
    assert.equal(matched[0]?.id, "c1");
  });

  it("ranks and pairs current and prior tax year parameters referenced by a guide", () => {
    const params: TaxParameterRecord[] = [
      {
        id: "p1",
        parameterKey: "eitc_investment_income_limit",
        label: "EITC investment income limit",
        jurisdiction: "federal",
        taxYear: 2025,
        effectiveFrom: "2025-01-01",
        effectiveTo: null,
        valueType: "currency",
        valueNumeric: 11950,
        valueText: "$11,950",
        unit: "dollars",
        authorityCitation: "Rev. Proc. 2024-40; IRS Pub. 596",
        authorityUrl: "https://www.irs.gov/publications/p596",
        status: "active",
        verifiedOn: "2026-01-10",
        notes: "Disqualified investment income ceiling.",
        topic: "Earned Income Tax Credit",
        sortOrder: 1,
      },
      {
        id: "p2",
        parameterKey: "eitc_investment_income_limit",
        label: "EITC investment income limit",
        jurisdiction: "federal",
        taxYear: 2024,
        effectiveFrom: "2024-01-01",
        effectiveTo: null,
        valueType: "currency",
        valueNumeric: 11600,
        valueText: "$11,600",
        unit: "dollars",
        authorityCitation: "Rev. Proc. 2023-34; IRS Pub. 596",
        authorityUrl: "https://www.irs.gov/publications/p596",
        status: "active",
        verifiedOn: "2025-01-10",
        notes: "Prior year ceiling.",
        topic: "Earned Income Tax Credit",
        sortOrder: 1,
      },
      {
        id: "p3",
        parameterKey: "business_mileage_rate",
        label: "Business standard mileage rate",
        jurisdiction: "federal",
        taxYear: 2025,
        effectiveFrom: "2025-01-01",
        effectiveTo: null,
        valueType: "rate",
        valueNumeric: 70,
        valueText: "70 cents per mile",
        unit: "cents_per_mile",
        authorityCitation: "Notice 2025-05",
        authorityUrl: "https://www.irs.gov/tax-professionals/standard-mileage-rates",
        status: "active",
        verifiedOn: "2026-01-10",
        notes: "",
        topic: "Mileage",
        sortOrder: 20,
      },
    ];

    const matched = matchGuideParameters(baseGuide, params);
    assert.equal(matched.length, 1);
    assert.equal(matched[0]?.key, "eitc_investment_income_limit");
    assert.equal(matched[0]?.changeText, "+$350");
  });

  it("maps guides to corresponding neurosymbolic simulator rule ids", () => {
    assert.equal(suggestSimulatorRuleForGuide(baseGuide), "eitc");
  });
});
