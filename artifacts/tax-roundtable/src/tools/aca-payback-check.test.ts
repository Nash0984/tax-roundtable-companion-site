import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_ACA_PAYBACK_PARAMS_2026,
  evaluateAcaPayback,
  fpl400Threshold,
} from "./aca-payback-check";

describe("ACA APTC payback shock estimator", () => {
  it("computes 2026 400% FPL thresholds for households 1 through 6", () => {
    assert.equal(fpl400Threshold(1), 62_600);
    assert.equal(fpl400Threshold(2), 84_600);
    assert.equal(fpl400Threshold(3), 106_600);
    assert.equal(fpl400Threshold(4), 128_600);
    assert.equal(fpl400Threshold(5), 150_600);
    assert.equal(fpl400Threshold(6), 172_600);
  });

  it("flags income just over the 400% cliff and detects IRA mitigation", () => {
    const res = evaluateAcaPayback({
      householdSize: 2,
      magi: 89_000,
      annualAptc: 9_600,
      age50OrOlder: false,
      hsaCoverage: "none",
    });
    assert.equal(res.exceeds400Cliff, true);
    assert.equal(res.dollarsOverCliff, 4_400);
    assert.equal(res.fullAptcAtRisk, 9_600);
    assert.equal(res.canMitigateWithIraOnly, true);
    assert.equal(res.canMitigateWithHsaOnly, false);
    assert.equal(res.canMitigateCombined, true);
  });

  it("supports age 50+ IRA and family HSA combined mitigation", () => {
    const res = evaluateAcaPayback({
      householdSize: 4,
      magi: 142_000,
      annualAptc: 12_000,
      age50OrOlder: true,
      hsaCoverage: "family",
    });
    assert.equal(res.dollarsOverCliff, 13_400);
    assert.equal(res.canMitigateWithIraOnly, false);
    assert.equal(res.canMitigateWithHsaOnly, false);
    assert.equal(res.canMitigateCombined, true);
    assert.equal(
      res.maxCombinedMitigation,
      DEFAULT_ACA_PAYBACK_PARAMS_2026.iraLimit50Plus + DEFAULT_ACA_PAYBACK_PARAMS_2026.hsaLimitFamily,
    );
  });

  it("reports no cliff when MAGI is at or below 400% FPL", () => {
    const res = evaluateAcaPayback({
      householdSize: 1,
      magi: 62_600,
      annualAptc: 4_800,
      age50OrOlder: false,
      hsaCoverage: "self",
    });
    assert.equal(res.exceeds400Cliff, false);
    assert.equal(res.dollarsOverCliff, 0);
    assert.equal(res.fullAptcAtRisk, 0);
    assert.equal(res.percentOfFpl, 400);
  });

  it("adds the $1,000 HSA catch-up when age 55+ with eligible coverage only", () => {
    const selfRes = evaluateAcaPayback({
      householdSize: 1,
      magi: 67_500,
      annualAptc: 4_800,
      age50OrOlder: true,
      hsaCoverage: "self",
      age55OrOlderForHsa: true,
    });
    assert.equal(
      selfRes.maxHsaDeduction,
      DEFAULT_ACA_PAYBACK_PARAMS_2026.hsaLimitSelf + 1_000,
    );

    const familyRes = evaluateAcaPayback({
      householdSize: 2,
      magi: 90_000,
      annualAptc: 6_000,
      age50OrOlder: true,
      hsaCoverage: "family",
      age55OrOlderForHsa: true,
    });
    assert.equal(
      familyRes.maxHsaDeduction,
      DEFAULT_ACA_PAYBACK_PARAMS_2026.hsaLimitFamily + 1_000,
    );

    const noneRes = evaluateAcaPayback({
      householdSize: 1,
      magi: 67_500,
      annualAptc: 4_800,
      age50OrOlder: true,
      hsaCoverage: "none",
      age55OrOlderForHsa: true,
    });
    assert.equal(noneRes.maxHsaDeduction, 0);
  });
});
