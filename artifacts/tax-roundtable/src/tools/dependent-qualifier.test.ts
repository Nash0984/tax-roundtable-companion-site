import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  EMPTY_DEPENDENT_ANSWERS,
  evaluateDependent,
  type DependentAnswers,
  type DependentLimits,
} from "./dependent-qualifier.ts";

const limits2026: DependentLimits = {
  taxYear: 2026,
  qualifyingRelativeGrossIncomeLimit: 5300,
  childTaxCreditMax: 2200,
  creditForOtherDependentsMax: 500,
};

function withAnswers(overrides: Partial<DependentAnswers>): DependentAnswers {
  return { ...EMPTY_DEPENDENT_ANSWERS, ...overrides };
}

describe("evaluateDependent prerequisites", () => {
  it("short-circuits when the filer can be claimed as a dependent", () => {
    const result = evaluateDependent(withAnswers({ canFilerBeClaimed: "yes" }), limits2026);
    assert.equal(result?.status, "not-dependent");
    assert.match(result?.headline ?? "", /Cannot claim dependents/);
  });

  it("short-circuits on joint return test unless refund-only", () => {
    const blocked = evaluateDependent(
      withAnswers({ canFilerBeClaimed: "no", personFiledJointReturn: "yes" }),
      limits2026,
    );
    assert.equal(blocked?.status, "not-dependent");

    const allowedToContinue = evaluateDependent(
      withAnswers({ canFilerBeClaimed: "no", personFiledJointReturn: "refund-only" }),
      limits2026,
    );
    assert.equal(allowedToContinue, null);
  });

  it("short-circuits when citizenship or residency test fails", () => {
    const result = evaluateDependent(
      withAnswers({
        canFilerBeClaimed: "no",
        personFiledJointReturn: "no",
        personCitizenOrResident: "no",
      }),
      limits2026,
    );
    assert.equal(result?.status, "not-dependent");
  });
});

describe("evaluateDependent qualifying child", () => {
  const baseChild = {
    canFilerBeClaimed: "no" as const,
    personFiledJointReturn: "no" as const,
    personCitizenOrResident: "yes" as const,
    meetsChildRelationship: "yes" as const,
    livedWithFilerOverHalfYear: "yes" as const,
    childProvidedOwnSupport: "no" as const,
    multiplePeopleCanClaimChild: "no" as const,
  };

  it("returns qualifying child with CTC note when under 17", () => {
    const result = evaluateDependent(
      withAnswers({ ...baseChild, meetsChildAge: "under-17" }),
      limits2026,
    );
    assert.equal(result?.status, "qualifying-child");
    assert.match(result?.creditNote ?? "", /Child Tax Credit/);
    assert.match(result?.creditNote ?? "", /\$2,200/);
    assert.ok(result?.notes.some((n) => /younger than the filer/i.test(n)));
  });

  it("uses Credit for Other Dependents note for 17-18, student under 24, and disabled", () => {
    for (const age of ["17-or-18", "student-under-24", "disabled"] as const) {
      const result = evaluateDependent(
        withAnswers({ ...baseChild, meetsChildAge: age }),
        limits2026,
      );
      assert.equal(result?.status, "qualifying-child");
      assert.match(result?.creditNote ?? "", /Credit for Other Dependents/);
      assert.match(result?.creditNote ?? "", /\$500/);
      if (age === "disabled") {
        assert.ok(!result?.notes.some((n) => /younger than the filer/i.test(n)));
      }
    }
  });

  it("returns needs-tie-breaker when multiple people can claim the child", () => {
    const result = evaluateDependent(
      withAnswers({
        ...baseChild,
        meetsChildAge: "under-17",
        multiplePeopleCanClaimChild: "yes",
      }),
      limits2026,
    );
    assert.equal(result?.status, "needs-tie-breaker");
    assert.ok(result?.notes.some((n) => /tie-breaker/i.test(n)));
  });

  it("returns null when qualifying child questions are incomplete", () => {
    const result = evaluateDependent(
      withAnswers({
        ...baseChild,
        meetsChildAge: "under-17",
        multiplePeopleCanClaimChild: null,
      }),
      limits2026,
    );
    assert.equal(result, null);
  });
});

describe("evaluateDependent qualifying relative", () => {
  const baseRelative = {
    canFilerBeClaimed: "no" as const,
    personFiledJointReturn: "no" as const,
    personCitizenOrResident: "yes" as const,
    meetsChildRelationship: "no" as const,
    isQualifyingChildOfAnother: "no" as const,
    meetsRelativeOrHousehold: "yes" as const,
    filerProvidedOverHalfSupport: "yes" as const,
  };

  it("passes strictly below gross income limit and fails at the exact limit", () => {
    const justUnder = evaluateDependent(
      withAnswers({ ...baseRelative, grossIncome: 5299 }),
      limits2026,
    );
    assert.equal(justUnder?.status, "qualifying-relative");
    assert.match(justUnder?.summary ?? "", /\$5,300/);
    assert.ok(justUnder?.notes.some((n) => /Head of Household/i.test(n)));

    const exactLimit = evaluateDependent(
      withAnswers({ ...baseRelative, grossIncome: 5300 }),
      limits2026,
    );
    assert.equal(exactLimit?.status, "not-dependent");
    assert.match(exactLimit?.summary ?? "", /strictly less than/i);
  });

  it("adds Form 2120 note for multiple support agreements", () => {
    const result = evaluateDependent(
      withAnswers({
        ...baseRelative,
        grossIncome: 2000,
        filerProvidedOverHalfSupport: "multiple-support",
      }),
      limits2026,
    );
    assert.equal(result?.status, "qualifying-relative");
    assert.ok(result?.notes.some((n) => /Form 2120/.test(n)));
  });

  it("blocks qualifying relative when person is another taxpayer's qualifying child", () => {
    const result = evaluateDependent(
      withAnswers({ ...baseRelative, isQualifyingChildOfAnother: "yes", grossIncome: 0 }),
      limits2026,
    );
    assert.equal(result?.status, "not-dependent");
  });

  it("falls through from child relationship when residency is no and adds Form 8332 note", () => {
    const result = evaluateDependent(
      withAnswers({
        canFilerBeClaimed: "no",
        personFiledJointReturn: "no",
        personCitizenOrResident: "yes",
        meetsChildRelationship: "yes",
        meetsChildAge: "under-17",
        livedWithFilerOverHalfYear: "no",
        isQualifyingChildOfAnother: "yes",
      }),
      limits2026,
    );
    assert.equal(result?.status, "not-dependent");
    assert.ok(result?.notes.some((n) => /Form 8332/.test(n)));
  });
});
