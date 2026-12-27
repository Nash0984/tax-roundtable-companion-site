import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { calculateW4Step3 } from "./w4-step3-credits.ts";

describe("calculateW4Step3", () => {
  it("computes Step 3(a), Step 3(b), and total when within income threshold", () => {
    const result = calculateW4Step3({
      isJointReturn: false,
      totalIncome: 65_000,
      qualifyingChildrenUnder17: 2,
      otherDependents: 1,
      childTaxCreditPerChild: 2300,
      otherDependentCredit: 500,
      otherCredits: 1200,
    });
    assert.equal(result.overIncomeThreshold, false);
    assert.equal(result.step3a, 4600);
    assert.equal(result.step3b, 500);
    assert.equal(result.step3Total, 6300);
  });

  it("zeroes Step 3(a) and 3(b) above $200,000 single / $400,000 joint", () => {
    const singleOver = calculateW4Step3({
      isJointReturn: false,
      totalIncome: 205_000,
      qualifyingChildrenUnder17: 2,
      otherDependents: 1,
      childTaxCreditPerChild: 2300,
      otherDependentCredit: 500,
      otherCredits: 1000,
    });
    assert.equal(singleOver.overIncomeThreshold, true);
    assert.equal(singleOver.step3a, 0);
    assert.equal(singleOver.step3b, 0);
    assert.equal(singleOver.step3Total, 1000);

    const jointUnder = calculateW4Step3({
      isJointReturn: true,
      totalIncome: 350_000,
      qualifyingChildrenUnder17: 1,
      otherDependents: 0,
      childTaxCreditPerChild: 2300,
      otherDependentCredit: 500,
      otherCredits: 0,
    });
    assert.equal(jointUnder.overIncomeThreshold, false);
    assert.equal(jointUnder.step3Total, 2300);
  });
});
