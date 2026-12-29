import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { emptyQrStatuses, QR_ITEMS, summarizeQr } from "./quality-review-runner";

describe("quality review runner", () => {
  it("tracks 18 Form 6729-C / Pub. 5838 items starting as pending", () => {
    assert.equal(QR_ITEMS.length, 18);
    assert.ok(QR_ITEMS.every((item) => !/Form 8867/.test(item.label)));
    const summary = summarizeQr(emptyQrStatuses());
    assert.equal(summary.total, 18);
    assert.equal(summary.pending, 18);
    assert.equal(summary.readyToSign, false);
    assert.match(summary.workpaperNote, /Form 6729-C/);
  });

  it("blocks signing when any item needs a fix and lists it in the note", () => {
    const statuses = Object.fromEntries(QR_ITEMS.map((item) => [item.id, "pass" as const]));
    statuses["bank-details"] = "fix";
    statuses["aca-health"] = "na";
    const summary = summarizeQr(statuses);
    assert.equal(summary.passed, 16);
    assert.equal(summary.needsFix, 1);
    assert.equal(summary.notApplicable, 1);
    assert.equal(summary.pending, 0);
    assert.equal(summary.readyToSign, false);
    assert.equal(summary.fixItems[0]?.id, "bank-details");
    assert.match(summary.workpaperNote, /#15:/);
    assert.match(summary.workpaperNote, /zero PII/i);
  });

  it("marks ready to sign when all items are pass or na", () => {
    const statuses = Object.fromEntries(
      QR_ITEMS.map((item, idx) => [item.id, idx === 12 ? ("na" as const) : ("pass" as const)]),
    );
    const summary = summarizeQr(statuses);
    assert.equal(summary.readyToSign, true);
    assert.match(summary.workpaperNote, /Ready for taxpayer signature/);
  });
});
