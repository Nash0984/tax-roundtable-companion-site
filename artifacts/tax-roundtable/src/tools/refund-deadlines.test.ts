import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { priorTaxYears, refundDeadline } from "./refund-deadlines";

const season = { activeTaxYear: 2026, hadExtension: false, today: "2027-02-01" };

describe("prior-year refund deadlines", () => {
  it("closes three years after April 15 of the filing year", () => {
    const y2023 = refundDeadline(2023, season);
    assert.equal(y2023.lastDay, "2027-04-15");
    assert.equal(y2023.daysLeft, 73);
    assert.equal(y2023.isOpen, true);
    assert.equal(refundDeadline(2022, season).isOpen, false);
  });

  it("is still open on the last day and closed the day after", () => {
    assert.equal(refundDeadline(2023, { ...season, today: "2027-04-15" }).isOpen, true);
    assert.equal(refundDeadline(2023, { ...season, today: "2027-04-16" }).isOpen, false);
  });

  it("adds six months when the client had an extension", () => {
    assert.equal(refundDeadline(2023, { ...season, hadExtension: true }).lastDay, "2027-10-15");
  });

  it("flags a last day that falls on a weekend", () => {
    assert.equal(refundDeadline(2024, season).fallsOnWeekend, true); // Saturday, April 15, 2028
    assert.equal(refundDeadline(2025, season).fallsOnWeekend, true); // Sunday, April 15, 2029
    assert.equal(refundDeadline(2023, season).fallsOnWeekend, false); // Thursday, April 15, 2027
  });

  it("e-files the current year and the two before it, and mails anything older", () => {
    assert.deepEqual(
      [2022, 2023, 2024, 2025, 2026].map((year) => refundDeadline(year, season).canEfile),
      [false, false, true, true, true],
    );
  });

  it("offers the four prior years", () => {
    assert.deepEqual(priorTaxYears(2026), [2022, 2023, 2024, 2025]);
  });
});
