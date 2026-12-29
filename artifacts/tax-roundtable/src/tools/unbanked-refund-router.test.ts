import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { routeUnbankedRefund } from "./unbanked-refund-router";

describe("Unbanked refund and Form 8888 router", () => {
  it("routes checking/savings with split to Form 8888 and notes savings bond cutoff", () => {
    const plan = routeUnbankedRefund({
      accountStatus: "checking-savings",
      splitRefund: "yes",
      canOpenAccountBeforeFiling: "no",
    });
    assert.equal(plan.route, "form-8888-split");
    assert.ok(plan.warnings.some((w) => /January 1, 2025/.test(w)));
  });

  it("routes unbanked filer who can open an account to Bank On", () => {
    const plan = routeUnbankedRefund({
      accountStatus: "none",
      splitRefund: "no",
      canOpenAccountBeforeFiling: "yes",
    });
    assert.equal(plan.route, "bank-on");
  });

  it("routes unbanked filer who cannot open an account to paper check / CP53E guidance", () => {
    const plan = routeUnbankedRefund({
      accountStatus: "none",
      splitRefund: "no",
      canOpenAccountBeforeFiling: "no",
    });
    assert.equal(plan.route, "paper-check-exception");
    assert.ok(plan.steps.some((s) => /CP53E/.test(s)));
  });

  it("warns prepaid card users to verify routing numbers outside the tool", () => {
    const plan = routeUnbankedRefund({
      accountStatus: "prepaid-direct-deposit",
      splitRefund: "no",
      canOpenAccountBeforeFiling: "no",
    });
    assert.equal(plan.route, "prepaid-check");
    assert.ok(plan.warnings.some((w) => /Do not type routing/i.test(w)));
  });
});
