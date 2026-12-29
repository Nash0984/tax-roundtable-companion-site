import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_EDUCATION_PARAMS_2026,
  estimateEducationCredits,
  parseDollarRange,
} from "./education-credits";

const baseInput = {
  filingStatus: "single" as const,
  magi: 45000,
  qualifiedExpenses: 4000,
  atLeastHalfTimeFirst4Years: true,
  hasDegreeProgram: true,
  noPrior4YearsAotc: true,
  noFelonyDrugConviction: true,
  hasWorkValidSsn: true,
};

describe("education credits estimator", () => {
  it("parses dollar range text safely from tax parameters", () => {
    assert.deepEqual(parseDollarRange("$80,000 to $90,000", [1, 2]), [80000, 90000]);
    assert.deepEqual(parseDollarRange("$160,000 to $180,000", [1, 2]), [160000, 180000]);
    assert.deepEqual(parseDollarRange("invalid", [80000, 90000]), [80000, 90000]);
  });

  it("computes full AOTC ($2,500, $1,000 refundable) vs LLC ($800) below phaseout", () => {
    const res = estimateEducationCredits(baseInput, DEFAULT_EDUCATION_PARAMS_2026);
    assert.equal(res.aotcTotal, 2500);
    assert.equal(res.aotcRefundable, 1000);
    assert.equal(res.aotcNonrefundable, 1500);
    assert.equal(res.llcTotal, 800);
    assert.equal(res.recommended, "aotc");
  });

  it("applies linear phaseout at midpoint for joint filers", () => {
    const res = estimateEducationCredits({
      ...baseInput,
      filingStatus: "joint",
      magi: 170000,
      qualifiedExpenses: 10000,
    });
    assert.equal(res.phaseoutFactor, 0.5);
    assert.equal(res.aotcTotal, 1250);
    assert.equal(res.aotcRefundable, 500);
    assert.equal(res.llcTotal, 1000);
    assert.equal(res.recommended, "aotc");
  });

  it("blocks MFS and routes ineligible AOTC students to LLC", () => {
    const mfs = estimateEducationCredits({ ...baseInput, filingStatus: "mfs" });
    assert.equal(mfs.mfsBlocked, true);
    assert.equal(mfs.recommended, "none");

    const grad = estimateEducationCredits({
      ...baseInput,
      atLeastHalfTimeFirst4Years: false,
      qualifiedExpenses: 10000,
    });
    assert.equal(grad.aotcEligible, false);
    assert.equal(grad.aotcTotal, 0);
    assert.equal(grad.llcTotal, 2000);
    assert.equal(grad.recommended, "llc");
  });

  it("blocks both credits in 2026 when a work-valid SSN is missing", () => {
    const res = estimateEducationCredits({ ...baseInput, hasWorkValidSsn: false });
    assert.equal(res.aotcTotal, 0);
    assert.equal(res.llcTotal, 0);
    assert.equal(res.recommended, "none");
  });
});
