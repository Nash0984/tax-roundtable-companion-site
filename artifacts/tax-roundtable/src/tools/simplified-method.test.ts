import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { calculateSimplifiedMethod, expectedMonthlyPayments } from "./simplified-method.ts";

describe("expectedMonthlyPayments", () => {
  it("maps every Table 1 age bracket boundary for single-life annuities after 1997", () => {
    const cases: Array<[number, number]> = [
      [45, 360],
      [55, 360],
      [56, 310],
      [60, 310],
      [61, 260],
      [65, 260],
      [66, 210],
      [70, 210],
      [71, 160],
      [82, 160],
    ];
    for (const [age, expected] of cases) {
      const result = expectedMonthlyPayments("after-1997", "single", age);
      assert.equal(result.tableUsed, "table-1");
      assert.equal(result.expectedPayments, expected, `age ${age}`);
    }
  });

  it("maps every Table 2 combined-age bracket boundary for joint annuities after 1997", () => {
    const cases: Array<[number, number]> = [
      [100, 410],
      [110, 410],
      [111, 360],
      [120, 360],
      [121, 310],
      [130, 310],
      [131, 260],
      [140, 260],
      [141, 210],
      [155, 210],
    ];
    for (const [combinedAge, expected] of cases) {
      const result = expectedMonthlyPayments("after-1997", "joint", combinedAge);
      assert.equal(result.tableUsed, "table-2");
      assert.equal(result.expectedPayments, expected, `combined age ${combinedAge}`);
    }
  });

  it("uses Table 1 for joint annuities starting Nov 19, 1996 through Dec 31, 1997", () => {
    const result = expectedMonthlyPayments("nov-1996-to-1997", "joint", 65);
    assert.equal(result.tableUsed, "table-1");
    assert.equal(result.expectedPayments, 260);
  });

  it("maps every pre-Nov-19-1996 age bracket boundary", () => {
    const cases: Array<[number, number]> = [
      [55, 300],
      [56, 260],
      [60, 260],
      [61, 240],
      [65, 240],
      [66, 170],
      [70, 170],
      [71, 120],
    ];
    for (const [age, expected] of cases) {
      const result = expectedMonthlyPayments("on-or-before-nov-18-1996", "single", age);
      assert.equal(result.tableUsed, "pre-nov-1996-table-1");
      assert.equal(result.expectedPayments, expected, `age ${age}`);
    }
  });

  it("floors fractional ages to whole years", () => {
    assert.equal(expectedMonthlyPayments("after-1997", "single", 55.9).expectedPayments, 360);
    assert.equal(expectedMonthlyPayments("after-1997", "joint", 120.8).expectedPayments, 360);
  });
});

describe("calculateSimplifiedMethod", () => {
  it("computes tax-free and taxable amounts for a partial-year annuity", () => {
    const result = calculateSimplifiedMethod({
      startPeriod: "after-1997",
      planType: "single",
      ageAtStart: 62,
      grossDistribution: 12_000,
      planCost: 26_000,
      previouslyRecovered: 0,
      monthsPaid: 6,
    });
    assert.equal(result.expectedPayments, 260);
    assert.equal(result.monthlyTaxFree, 100);
    assert.equal(result.annualAllowance, 600);
    assert.equal(result.taxFreeThisYear, 600);
    assert.equal(result.taxableAmount, 11_400);
    assert.equal(result.remainingCostAfterThisYear, 25_400);
    assert.equal(result.costFullyRecoveredBeforeYear, false);
    assert.equal(result.costFullyRecoveredThisYear, false);
  });

  it("caps tax-free recovery at remaining basis in the final recovery year", () => {
    const result = calculateSimplifiedMethod({
      startPeriod: "after-1997",
      planType: "single",
      ageAtStart: 65,
      grossDistribution: 18_000,
      planCost: 26_000,
      previouslyRecovered: 25_500,
      monthsPaid: 12,
    });
    assert.equal(result.annualAllowance, 1_200);
    assert.equal(result.remainingBeforeThisYear, 500);
    assert.equal(result.taxFreeThisYear, 500);
    assert.equal(result.taxableAmount, 17_500);
    assert.equal(result.remainingCostAfterThisYear, 0);
    assert.equal(result.costFullyRecoveredThisYear, true);
    assert.equal(result.costFullyRecoveredBeforeYear, false);
  });

  it("makes the full distribution taxable when basis was already recovered", () => {
    const result = calculateSimplifiedMethod({
      startPeriod: "after-1997",
      planType: "single",
      ageAtStart: 66,
      grossDistribution: 24_000,
      planCost: 21_000,
      previouslyRecovered: 21_000,
      monthsPaid: 12,
    });
    assert.equal(result.remainingBeforeThisYear, 0);
    assert.equal(result.taxFreeThisYear, 0);
    assert.equal(result.taxableAmount, 24_000);
    assert.equal(result.costFullyRecoveredBeforeYear, true);
    assert.equal(result.costFullyRecoveredThisYear, false);
  });

  it("never exceeds the gross distribution received this year", () => {
    const result = calculateSimplifiedMethod({
      startPeriod: "after-1997",
      planType: "single",
      ageAtStart: 62,
      grossDistribution: 400,
      planCost: 26_000,
      previouslyRecovered: 0,
      monthsPaid: 12,
    });
    assert.equal(result.annualAllowance, 1_200);
    assert.equal(result.taxFreeThisYear, 400);
    assert.equal(result.taxableAmount, 0);
    assert.equal(result.remainingCostAfterThisYear, 25_600);
  });

  it("flags age 75+ single, combined age 140+ joint, and pre-Nov-1996 cautions", () => {
    const single75 = calculateSimplifiedMethod({
      startPeriod: "after-1997",
      planType: "single",
      ageAtStart: 75,
      grossDistribution: 10_000,
      planCost: 16_000,
      previouslyRecovered: 0,
      monthsPaid: 12,
    });
    assert.equal(single75.showAge75GuaranteeWarning, true);
    assert.equal(single75.showPre1997Caution, false);

    const jointPrimary76 = calculateSimplifiedMethod({
      startPeriod: "after-1997",
      planType: "joint",
      ageAtStart: 126,
      primaryAnnuitantAge: 76,
      grossDistribution: 10_000,
      planCost: 26_000,
      previouslyRecovered: 0,
      monthsPaid: 12,
    });
    assert.equal(jointPrimary76.showAge75GuaranteeWarning, true);

    const jointPrimary71 = calculateSimplifiedMethod({
      startPeriod: "after-1997",
      planType: "joint",
      ageAtStart: 142,
      primaryAnnuitantAge: 71,
      grossDistribution: 10_000,
      planCost: 26_000,
      previouslyRecovered: 0,
      monthsPaid: 12,
    });
    assert.equal(jointPrimary71.showAge75GuaranteeWarning, false);

    const pre1997 = calculateSimplifiedMethod({
      startPeriod: "on-or-before-nov-18-1996",
      planType: "single",
      ageAtStart: 64,
      grossDistribution: 12_000,
      planCost: 24_000,
      previouslyRecovered: 0,
      monthsPaid: 12,
    });
    assert.equal(pre1997.showPre1997Caution, true);
    assert.equal(pre1997.showAge75GuaranteeWarning, false);
  });
});
