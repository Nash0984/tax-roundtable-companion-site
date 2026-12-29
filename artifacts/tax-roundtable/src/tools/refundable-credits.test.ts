import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  findByStatusCode,
  normalizeStatusCode,
  refundableCredits,
  refundedPartStatus,
  type CreditAnswers,
  type CreditPerson,
} from "./refundable-credits";

const person = (workSsn: boolean, status: CreditPerson["status"]): CreditPerson => ({ workSsn, status });
const answer = (changes: Partial<CreditAnswers>): CreditAnswers => ({
  filing: "unmarried",
  taxpayer: person(true, "yes"),
  livedApartWithChild: false,
  ...changes,
});
const results = (changes: Partial<CreditAnswers>) =>
  Object.fromEntries(refundableCredits(answer(changes)).map((r) => [r.credit, [r.againstTax, r.refunded]]));

describe("refundable credits", () => {
  it("allows every credit to a single citizen with a work SSN", () => {
    assert.deepEqual(results({}), {
      "Child Tax Credit": ["yes", "yes"],
      "Earned Income Tax Credit": ["yes", "yes"],
      "American Opportunity Credit": ["yes", "yes"],
      "Adoption Credit": ["yes", "yes"],
      "Lifetime Learning Credit": ["yes", "none"],
      "Credit for Other Dependents": ["yes", "none"],
    });
  });

  it("keeps credits against tax but not the refunded part for a DACA holder with a work SSN", () => {
    const r = results({ taxpayer: person(true, "no") });
    assert.deepEqual(r["Child Tax Credit"], ["yes", "no"]);
    assert.deepEqual(r["Earned Income Tax Credit"], ["yes", "no"]);
    assert.deepEqual(r["Adoption Credit"], ["yes", "no"]);
  });

  it("leaves an ITIN filer the adoption and other dependents credits only", () => {
    const r = results({ taxpayer: person(false, "no") });
    assert.deepEqual(Object.keys(r).filter((credit) => r[credit]![0] === "yes"), [
      "Adoption Credit",
      "Credit for Other Dependents",
    ]);
  });

  it("does not treat a missing SSN as a missing status", () => {
    assert.deepEqual(results({ taxpayer: person(false, "yes") })["Adoption Credit"], ["yes", "yes"]);
  });

  it("needs one spouse's SSN for the child and education credits, and both for the EITC", () => {
    const r = results({ filing: "joint", taxpayer: person(false, "no"), spouse: person(true, "yes") });
    assert.deepEqual(r["Child Tax Credit"], ["yes", "yes"]);
    assert.deepEqual(r["American Opportunity Credit"], ["yes", "yes"]);
    assert.deepEqual(r["Lifetime Learning Credit"], ["yes", "none"]);
    assert.deepEqual(r["Earned Income Tax Credit"], ["no", "no"]);
  });

  it("applies the separate-return rules credit by credit", () => {
    const together = results({ filing: "separate" });
    assert.equal(together["Child Tax Credit"]![0], "yes");
    assert.equal(together["Earned Income Tax Credit"]![0], "no");
    assert.equal(together["Adoption Credit"]![0], "no");
    const apart = results({ filing: "separate", livedApartWithChild: true });
    assert.equal(apart["Earned Income Tax Credit"]![0], "yes");
    assert.equal(apart["Adoption Credit"]![0], "yes");
    assert.equal(apart["American Opportunity Credit"]![0], "no");
    assert.equal(apart["Lifetime Learning Credit"]![0], "no");
    const legallySeparated = results({ filing: "separate", legallySeparatedWithChild: true });
    assert.equal(legallySeparated["Earned Income Tax Credit"]![0], "yes");
    assert.equal(legallySeparated["Adoption Credit"]![0], "no");
    const apartWithoutHomeCost = results({
      filing: "separate",
      livedApartWithChild: true,
      paidOverHalfHomeCost: false,
    });
    assert.equal(apartWithoutHomeCost["Earned Income Tax Credit"]![0], "yes");
    assert.equal(apartWithoutHomeCost["Adoption Credit"]![0], "no");
  });

  it("lets one qualifying spouse settle a joint return, whichever spouse it is", () => {
    for (const [a, b] of [["yes", "no"], ["no", "yes"], ["unsettled", "yes"]] as const) {
      assert.equal(refundedPartStatus(answer({ filing: "joint", taxpayer: person(true, a), spouse: person(true, b) })), "yes");
    }
    assert.equal(refundedPartStatus(answer({ filing: "joint", taxpayer: person(true, "no"), spouse: person(true, "conditions") })), "ask");
    assert.equal(refundedPartStatus(answer({ filing: "joint", taxpayer: person(true, "no"), spouse: person(true, "no") })), "no");
  });

  it("ignores a leftover spouse answer when the return is not joint", () => {
    assert.equal(refundedPartStatus(answer({ taxpayer: person(true, "no"), spouse: person(true, "yes") })), "no");
    assert.equal(results({ taxpayer: person(true, "yes"), spouse: person(false, "no") })["Earned Income Tax Credit"]![0], "yes");
  });
});

describe("status codes", () => {
  const statuses = [
    { id: "green-card", codes: [], codeFamilies: ["IR", "CR", "F", "E", "DV"] },
    { id: "after-refugee", codes: [], codeFamilies: ["RE", "AS"] },
    { id: "refugee", codes: ["RE1", "A03"], codeFamilies: [] },
    { id: "withholding", codes: ["A10"], codeFamilies: [] },
    { id: "torture", codes: ["A10", "C18"], codeFamilies: [] },
    { id: "asylum-pending", codes: ["C08"], codeFamilies: [] },
    { id: "visa", codes: ["F1"], codeFamilies: [] },
  ];
  const find = (text: string) => findByStatusCode(statuses, text).map((s) => s.id);

  it("reads the ways people write a work permit category", () => {
    for (const text of ["C08", "c8", "(c)(8)", "C-08"]) assert.equal(normalizeStatusCode(text), "C08", text);
    assert.equal(normalizeStatusCode("ir1"), "IR1");
  });

  it("tells look-alike codes apart", () => {
    assert.deepEqual(find("RE1"), ["refugee"]);
    assert.deepEqual(find("RE6"), ["after-refugee"]);
    assert.deepEqual(find("F1"), ["visa"]);
    assert.deepEqual(find("F11"), ["green-card"]);
  });

  it("returns every status that shares a code, and nothing for an unknown one", () => {
    assert.deepEqual(find("A10"), ["withholding", "torture"]);
    assert.deepEqual(find("ZZ9"), []);
    assert.deepEqual(find("C"), []);
  });
});
