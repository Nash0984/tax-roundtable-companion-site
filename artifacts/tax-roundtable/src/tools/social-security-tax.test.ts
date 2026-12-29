import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_SS_TAX_PARAMS_2026,
  estimateSocialSecurityTaxable,
} from "./social-security-tax";

describe("Social Security taxation estimator", () => {
  it("returns $0 taxable when provisional income is at or below the single base", () => {
    const res = estimateSocialSecurityTaxable(
      {
        filingStatus: "single",
        totalSsBenefits: 20000,
        otherTaxableIncome: 15000,
        taxExemptInterest: 0,
      },
      DEFAULT_SS_TAX_PARAMS_2026,
    );
    assert.equal(res.provisionalIncome, 25000);
    assert.equal(res.tier, "0%");
    assert.equal(res.taxableAmount, 0);
  });

  it("computes the 50% tier correctly for a single filer", () => {
    const res = estimateSocialSecurityTaxable({
      filingStatus: "single",
      totalSsBenefits: 20000,
      otherTaxableIncome: 20000,
      taxExemptInterest: 1000,
    });
    // Provisional = 20000 + 1000 + 10000 = 31000 -> 50% of (31000 - 25000) = 3000
    assert.equal(res.provisionalIncome, 31000);
    assert.equal(res.tier, "up to 50%");
    assert.equal(res.taxableAmount, 3000);
  });

  it("computes the 85% tier capped at 85% of benefits for a joint filer", () => {
    const res = estimateSocialSecurityTaxable({
      filingStatus: "joint",
      totalSsBenefits: 30000,
      otherTaxableIncome: 100000,
      taxExemptInterest: 0,
    });
    assert.equal(res.tier, "up to 85%");
    assert.equal(res.taxableAmount, 25500);
    assert.equal(res.percentTaxable, 85);
  });

  it("applies the $0 base rule for MFS filers who lived together", () => {
    const res = estimateSocialSecurityTaxable({
      filingStatus: "mfs-together",
      totalSsBenefits: 10000,
      otherTaxableIncome: 10000,
      taxExemptInterest: 0,
    });
    assert.equal(res.baseAmount, 0);
    assert.equal(res.tier, "up to 85%");
    assert.equal(res.taxableAmount, 8500);
  });
});
