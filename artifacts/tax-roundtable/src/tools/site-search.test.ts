import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildSearchDocuments,
  expandQuery,
  groupHits,
  indexDocuments,
  searchSite,
  searchWords,
  type SearchDocument,
} from "./site-search";

const doc = (id: string, title: string, more: Partial<SearchDocument> = {}): SearchDocument => ({
  id, title, group: "Tax prep guides", summary: "", href: `/${id}/`, keywords: "", body: "", ...more,
});
const index = indexDocuments([
  doc("aotc", "American Opportunity Credit, most per student", { group: "Tax numbers", taxYear: 2026 }),
  doc("aotc-old", "American Opportunity Credit, most per student", { group: "Tax numbers", taxYear: 2025 }),
  doc("cp75", "CP75: The IRS is checking your credits", { group: "IRS letters and e-file rejects", keywords: "CP75 CP75A audit" }),
  doc("ind507", "IND-507-01: Dependent already claimed", { group: "IRS letters and e-file rejects", keywords: "IND-507-01" }),
  doc("marketplace", "Marketplace coverage and Form 8962", { keywords: "1095-a ptc" }),
  doc("w2", "Check your W-2 before you file", { group: "Handouts to print", keywords: "handout" }),
  doc("limits", "Income limits", { body: "The amount is $5,300 for 2026. Credits may apply." }),
]);
const synonyms = [
  { phrase: "education credit", means: ["american opportunity"] },
  { phrase: "credit", means: ["wrong"] },
  { phrase: "health insurance", means: ["marketplace"] },
];
const find = (query: string, taxYear?: number) => searchSite(index, query, { synonyms, taxYear }).map((hit) => hit.id);

describe("site search", () => {
  it("finds a form or code however it is typed", () => {
    for (const query of ["1095-A", "1095a", "1095 A", "form 1095-A"]) assert.ok(find(query)[0] === "marketplace", query);
    for (const query of ["CP75", "cp 75", "cp-75", "CP75A"]) assert.equal(find(query)[0], "cp75", query);
    for (const query of ["IND-507", "ind 507", "ind-507-01"]) assert.deepEqual(find(query), ["ind507"], query);
    for (const query of ["W-2", "w2"]) assert.deepEqual(find(query), ["w2"], query);
  });

  it("finds a dollar amount with or without the comma", () => {
    for (const query of ["$5,300", "5300"]) assert.deepEqual(find(query), ["limits"], query);
  });

  it("understands everyday words", () => {
    assert.deepEqual(find("education credit", 2026).slice(0, 1), ["aotc"]);
    assert.deepEqual(find("health insurance"), ["marketplace"]);
  });

  it("ignores small words and plurals", () => {
    assert.ok(find("how do I check my W-2?").includes("w2"));
    assert.ok(find("income limit").includes("limits"));
    assert.ok(find("dependents").includes("ind507"));
  });

  it("puts pages with every word first, and marks the rest as partial", () => {
    const pages = indexDocuments([
      doc("both", "Student loan interest"),
      doc("one", "Student visas"),
      doc("other", "Mileage"),
      doc("more", "Loan payoff letters"),
    ]);
    const hits = searchSite(pages, "student loan interest");
    assert.deepEqual([hits[0]!.id, hits[0]!.partial], ["both", undefined]);
    assert.ok(hits.slice(1).every((hit) => hit.partial));
    assert.ok(!hits.some((hit) => hit.id === "other"));
  });

  it("answers a full question when one word is missing from the page", () => {
    const hits = searchSite(index, "how much can my client get for the american opportunity credit per year", { taxYear: 2026 });
    assert.equal(hits[0]?.id, "aotc");
    assert.equal(hits[0]?.partial, true);
  });

  it("shows nothing when the words that matter are not on the site", () => {
    assert.deepEqual(find("credit for a unicorn farm"), []);
    assert.deepEqual(find("unicorn"), []);
  });

  it("does not match letters inside words", () => {
    assert.deepEqual(find("ket"), []);
    assert.deepEqual(find(""), []);
    assert.deepEqual(find("  ? "), []);
  });

  it("copes with symbols and very long searches", () => {
    assert.deepEqual(find("<script>alert(1)</script>"), []);
    assert.deepEqual(find("%%% *** ((("), []);
    assert.ok(Array.isArray(find("credit ".repeat(500))));
  });

  it("puts a title match above a match in the text", () => {
    const ids = find("credit", 2026);
    assert.ok(ids.indexOf("aotc") < ids.indexOf("limits"));
  });

  it("puts the exact words above longer words and scattered ones", () => {
    const refunds = indexDocuments([
      doc("actc", "Refundable part of the status credit"),
      doc("hold", "Refund status is on hold"),
      doc("both", "Status of a late refund"),
    ]);
    assert.deepEqual(searchSite(refunds, "refund status").map((hit) => hit.id), ["hold", "both", "actc"]);
  });

  it("keeps other tax years out unless asked", () => {
    assert.deepEqual(find("american opportunity", 2026), ["aotc"]);
    assert.deepEqual(find("american opportunity").sort(), ["aotc", "aotc-old"]);
  });

  it("groups hits with the best group first", () => {
    const groups = groupHits(searchSite(index, "credits", { synonyms: [], taxYear: 2026 }));
    assert.equal(groups[0]!.hits[0]!.id, "aotc");
    assert.equal(new Set(groups.map((g) => g.group)).size, groups.length);
  });

  it("splits words the way people type them", () => {
    assert.deepEqual(searchWords("Form 1095-A, $1,234"), ["form", "1095", "a", "1095a", "1234"]);
    assert.deepEqual(expandQuery("What is the education credit?", synonyms)[1], ["american", "opportunity"]);
  });

  it("normalizes spaced IRS forms, notices, rejects, and schedules", async () => {
    const { normalizeIrsCodes } = await import("./site-search");
    assert.equal(normalizeIrsCodes("cp 75"), "cp75");
    assert.equal(normalizeIrsCodes("5071 c"), "5071c");
    assert.equal(normalizeIrsCodes("ind 507"), "ind507");
    assert.equal(normalizeIrsCodes("1099 da"), "1099da");
    assert.equal(normalizeIrsCodes("sch 1a"), "schedule 1a");
    assert.equal(normalizeIrsCodes("sch 1 a"), "schedule 1a");
    assert.equal(normalizeIrsCodes("w 7"), "w7");
    assert.equal(normalizeIrsCodes("sch c"), "schedule c");
    assert.equal(normalizeIrsCodes("sch 3a"), "schedule 3a");
  });

  it("indexes the dependent qualifier, 1099-R, PR 81, and new zero-PII calculators", () => {
    const emptyBootstrap = {
      activeTaxYear: 2026,
      parameters: [],
      letters: [],
      rejectCodes: [],
      guides: [],
      corrections: [],
      files: [],
      links: [],
      topics: [],
      starterSets: [],
      prompts: [],
      taxSeasons: [],
      trainingRoleOptions: [],
      settings: {},
      contentAsOf: "2026-12-27",
      source: "neon",
      isSample: false,
      correctionsSync: { lastSuccessAt: null, lastAttemptAt: null, lastAttemptSucceeded: false },
    } as unknown as Parameters<typeof buildSearchDocuments>[0];
    const builtIndex = indexDocuments(buildSearchDocuments(emptyBootstrap));
    assert.equal(searchSite(builtIndex, "qualifying relative gross income")[0]?.id, "page-dependent");
    assert.equal(searchSite(builtIndex, "1099-r simplified method box 9b")[0]?.id, "page-1099r");
    assert.equal(searchSite(builtIndex, "ttoc box 14b tipped occupation")[0]?.id, "page-tipped-jobs");
    assert.equal(searchSite(builtIndex, "2027 w4 step 3 credits")[0]?.id, "page-w4-step3");
    assert.equal(searchSite(builtIndex, "litc tas offset bypass refund")[0]?.id, "page-taxpayer-resources");
    assert.equal(searchSite(builtIndex, "aca 1095-a payback cliff")[0]?.id, "page-aca-payback");
    assert.equal(searchSite(builtIndex, "gig rideshare schedule c mileage")[0]?.id, "page-gig-schedule-c");
    assert.equal(searchSite(builtIndex, "unbanked form 8888")[0]?.id, "page-unbanked-refund");
    assert.equal(searchSite(builtIndex, "13614-c intake slip")[0]?.id, "page-intake-qr-slip");
    assert.equal(searchSite(builtIndex, "form 6729-c quality review")[0]?.id, "page-qr-runner");
    assert.equal(searchSite(builtIndex, "filing status considered unmarried")[0]?.id, "page-filing-status");
    assert.equal(searchSite(builtIndex, "form 8863 aotc llc")[0]?.id, "page-education-credits");
    assert.equal(searchSite(builtIndex, "ssa-1099 provisional income")[0]?.id, "page-ss-tax");
  });
});
