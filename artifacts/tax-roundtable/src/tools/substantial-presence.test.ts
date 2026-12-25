import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { substantialPresence } from "./substantial-presence";

const test2026 = (thisYear: number, lastYear: number, yearBefore: number) =>
  substantialPresence(2026, { thisYear, lastYear, yearBefore });

describe("substantial presence test", () => {
  it("matches the example in IRS Pub. 519: 120 days in each of three years is 180", () => {
    const result = test2026(120, 120, 120);
    assert.equal(result.countedDays, 180);
    assert.equal(result.isResident, false);
  });

  it("meets the test at exactly 183 days", () => {
    assert.equal(test2026(183, 0, 0).isResident, true);
    assert.equal(test2026(122, 122, 122).isResident, true); // 122 + 40.67 + 20.33
    assert.equal(test2026(182, 0, 0).isResident, false);
  });

  it("needs 31 days in the current year, whatever the earlier years", () => {
    const result = test2026(30, 365, 366);
    assert.equal(result.isResident, false);
    assert.equal(result.under31Days, true);
  });

  it("allows 366 days only in a leap year", () => {
    assert.equal(test2026(400, 0, 0).countedDays, 365);
    assert.equal(test2026(0, 0, 400).countedDays, 366 / 6);
  });
});
