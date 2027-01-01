import assert from "node:assert/strict";
import test from "node:test";
import {
  evaluateBalanceDueHardship,
  evaluatePostFilingCase,
  evaluatePreQueueGuard,
} from "./hr11373-ops-checks";

test("pre-queue check blocks staff bank account and post-QR change without Form 8879 re-signing", () => {
  const blocked = evaluatePreQueueGuard({
    efinVerified: true,
    preparerRole: "vita_volunteer",
    ptinVerified: false,
    bankOwnership: "staff_or_third_party",
    postQrChange: "bank_changed",
    form8879Resigned: false,
  });
  assert.equal(blocked.canReleaseToQueue, false);
  assert.equal(blocked.requiresForm8879Resign, true);
  assert.ok(blocked.findings.some((f) => f.code === "BANK_BLOCKED"));
  assert.ok(blocked.findings.some((f) => f.code === "FORM_8879_RESIGN_REQUIRED"));

  const cleared = evaluatePreQueueGuard({
    efinVerified: true,
    preparerRole: "vita_volunteer",
    ptinVerified: false,
    bankOwnership: "taxpayer_verified",
    postQrChange: "address_changed",
    form8879Resigned: true,
  });
  assert.equal(cleared.canReleaseToQueue, true);
  assert.equal(cleared.requiresForm8879Resign, false);
});

test("hardship check computes 250% FPL and surfaces pre-file Form 911 OBR hold warning", () => {
  const res = evaluateBalanceDueHardship({
    householdSize: 2,
    region: "contiguous48",
    adjustedGrossIncome: 48_000,
    cannotPayLivingExpenses: true,
    expectingRefundWithTaxDebt: true,
    hasEitc: true,
  });
  assert.equal(res.fpl100, 21_150);
  assert.equal(res.fpl250Threshold, 52_875);
  assert.equal(res.atOrBelow250Fpl, true);
  assert.equal(res.showPreFileObrWarning, true);
  assert.ok(res.options.some((o) => o.id === "installment_waiver"));
  assert.ok(res.options.some((o) => o.id === "cnc"));
});

test("IRS letter check flags <= $100,000 Small Tax Case, immediate credit-ban review, and abroad math-error date", () => {
  const spring2027 = evaluatePostFilingCase({
    deficiencyAmount: 75_000,
    hasCreditBan: true,
    creditBanYears: "2",
    noticeKind: "math_error",
    noticeDateIso: "2027-03-01",
    taxpayerAbroad: true,
    asOfIso: "2027-03-10",
  });
  assert.ok(spring2027.flags.some((f) => f.title.includes("Small Tax Case")));
  assert.ok(spring2027.flags.some((f) => f.title.includes("Immediate Tax Court review")));
  assert.equal(spring2027.deadline?.daysAllowedLabel, "60 days");
  assert.equal(spring2027.deadline?.dueDateIso, "2027-04-30");

  const fall2027 = evaluatePostFilingCase({
    deficiencyAmount: null,
    hasCreditBan: false,
    creditBanYears: null,
    noticeKind: "math_error",
    noticeDateIso: "2027-07-01",
    taxpayerAbroad: true,
    asOfIso: "2027-07-05",
  });
  assert.equal(fall2027.deadline?.daysAllowedLabel, "120 days");
  assert.equal(fall2027.deadline?.dueDateIso, "2027-10-29");
});
