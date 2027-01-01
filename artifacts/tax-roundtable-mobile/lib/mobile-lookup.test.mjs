import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildMobileLookupEntries,
  buildWebToolUrl,
  filterMobileLookupEntries,
} from "./mobile-lookup.ts";

const entries = buildMobileLookupEntries(
  [
    {
      id: "audit",
      codes: ["CP75", "CP75A"],
      title: "Audit of refundable credits",
      summary: "Refund held until proof is sent.",
      replyNeeded: true,
      deadline: "30 days",
      steps: ["Send copies of proof."],
      papers: ["Birth certificates"],
      siteNote: "Offer LITC handoff.",
      keywords: ["eitc", "proof"],
      sources: [{ label: "IRS CP75", url: "https://www.irs.gov/individuals/understanding-your-cp75-notice" }],
      verifiedOn: "2026-12-25",
    },
    {
      id: "identity",
      codes: ["CP5071", "5071C"],
      title: "Verify your identity",
      summary: "Return is paused for identity check.",
      replyNeeded: true,
      deadline: "30 days",
      steps: ["Verify online or by phone."],
      papers: ["Photo ID"],
      siteNote: "",
      keywords: ["refund on hold"],
      sources: [{ label: "IRS 5071C", url: "https://www.irs.gov/individuals/understanding-your-letter-5071c-or-6331c" }],
      verifiedOn: "2026-12-25",
    },
  ],
  [
    {
      code: "IND-507-01",
      title: "Dependent already claimed",
      category: "Dependent",
      severity: "very-common",
      summary: "Another return already claimed this dependent.",
      fixSteps: ["Confirm SSN and custody."],
      taxslayerPath: "Basic Information > Dependents",
      authorityCitation: "IRS MeF",
      authorityUrl: "https://www.irs.gov/",
      relatedForms: ["Schedule EIC"],
      taxYear: 2026,
      verifiedOn: "2026-12-25",
    },
    {
      code: "F8962-070",
      title: "Missing Form 8962",
      category: "Healthcare",
      severity: "common",
      summary: "Marketplace coverage needs reconciliation.",
      fixSteps: ["Enter Form 1095-A."],
      taxslayerPath: "Health Insurance > 1095-A",
      authorityCitation: "IRS Form 8962",
      authorityUrl: "https://www.irs.gov/forms-pubs/about-form-8962",
      relatedForms: ["Form 1095-A"],
      taxYear: 2026,
      verifiedOn: "2026-12-25",
    },
  ],
);

describe("mobile lookup and web tool URL builder", () => {
  it("finds IRS letters and reject codes with spaced or embedded queries", () => {
    assert.deepEqual(
      filterMobileLookupEntries(entries, "cp 75", "all").map((e) => e.key),
      ["letter-audit"],
    );
    assert.deepEqual(
      filterMobileLookupEntries(entries, "client got 5071 c letter", "all").map((e) => e.key),
      ["letter-identity"],
    );
    assert.deepEqual(
      filterMobileLookupEntries(entries, "ind 507", "all").map((e) => e.key),
      ["reject-IND-507-01"],
    );
    assert.deepEqual(
      filterMobileLookupEntries(entries, "how do I fix f 8962 070 reject", "all").map((e) => e.key),
      ["reject-F8962-070"],
    );
    assert.deepEqual(
      filterMobileLookupEntries(entries, "refund on hold", "letter").map((e) => e.key),
      ["letter-identity"],
    );
    assert.deepEqual(
      filterMobileLookupEntries(entries, "", "Healthcare").map((e) => e.key),
      ["reject-F8962-070"],
    );
  });

  it("validates web tool URLs strictly", () => {
    assert.equal(
      buildWebToolUrl("https://free-tax-prep-navigator.cloud.run", "/tools/"),
      "https://free-tax-prep-navigator.cloud.run/tools/",
    );
    assert.equal(
      buildWebToolUrl("http://localhost:8080", "/prwora/"),
      "http://localhost:8080/prwora/",
    );
    assert.equal(buildWebToolUrl("http://example.com", "/tools/"), null);
    assert.equal(buildWebToolUrl("https://free-tax-prep-navigator.cloud.run", "//evil.example"), null);
    assert.equal(buildWebToolUrl("not-a-url", "/tools/"), null);
  });
});
