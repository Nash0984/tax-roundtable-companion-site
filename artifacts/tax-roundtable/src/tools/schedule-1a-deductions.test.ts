import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { schedule1ADeductions, type Schedule1AInput } from "./schedule-1a-deductions";

const base: Schedule1AInput = {
  filingStatus: "single",
  modifiedAgi: 40_000,
  tips: 0,
  overtimePremium: 0,
  carLoanInterest: 0,
  peopleAge65: 0,
};
const work = (changes: Partial<Schedule1AInput>) => schedule1ADeductions({ ...base, ...changes });

// Each figure is worked by hand from the lines of the 2025 Schedule 1-A.
describe("Schedule 1-A deductions", () => {
  it("allows the full amount under the income thresholds, up to each limit", () => {
    assert.deepEqual(work({ tips: 30_000, overtimePremium: 20_000, carLoanInterest: 12_000, peopleAge65: 1 }), {
      tips: 25_000,
      overtime: 12_500,
      carLoanInterest: 10_000,
      seniors: 6_000,
      total: 53_500,
    });
    assert.equal(work({ filingStatus: "joint", overtimePremium: 30_000 }).overtime, 25_000);
  });

  it("reduces the senior deduction once for each spouse who is 65 or older", () => {
    // Line 33: 200,000 - 150,000 = 50,000. Line 34: 3,000. Line 35: 3,000, entered on 36a and 36b.
    assert.equal(work({ filingStatus: "joint", modifiedAgi: 200_000, peopleAge65: 2 }).seniors, 6_000);
    assert.equal(work({ filingStatus: "joint", modifiedAgi: 200_000, peopleAge65: 1 }).seniors, 3_000);
    assert.equal(work({ filingStatus: "joint", modifiedAgi: 250_000, peopleAge65: 2 }).seniors, 0);
    assert.equal(work({ modifiedAgi: 100_000, peopleAge65: 1 }).seniors, 4_500);
    assert.equal(work({ peopleAge65: 2 }).seniors, 6_000, "one person on a single return");
  });

  it("rounds down to whole $1,000 steps for tips and overtime, and up for car loan interest", () => {
    // 152,900 is 2.9 steps over 150,000: 2 steps, $200.
    assert.equal(work({ modifiedAgi: 152_900, tips: 5_000 }).tips, 4_800);
    assert.equal(work({ modifiedAgi: 152_900, overtimePremium: 5_000 }).overtime, 4_800);
    // 102,100 is 2.1 steps over 100,000: 3 steps, $600.
    assert.equal(work({ modifiedAgi: 102_100, carLoanInterest: 3_000 }).carLoanInterest, 2_400);
  });

  it("allows only car loan interest on a separate return", () => {
    const result = work({ filingStatus: "separate", tips: 1_000, overtimePremium: 1_000, carLoanInterest: 1_000, peopleAge65: 1 });
    assert.deepEqual(result, { tips: 0, overtime: 0, carLoanInterest: 1_000, seniors: 0, total: 1_000 });
  });

  it("treats blank and negative entries as zero", () => {
    assert.equal(work({ modifiedAgi: Number.NaN, tips: -5, overtimePremium: Number.NaN }).total, 0);
  });
});
