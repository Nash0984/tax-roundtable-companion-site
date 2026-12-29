import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { evaluateScheduleC } from "./gig-schedule-c";

const noFlags = {
  inventoryOrCogs: false,
  employeesOrContractLabor: false,
  homeOffice: false,
  actualVehicleOrDepreciation: false,
  multipleBusinessesOverLimit: false,
};

describe("Schedule C scope and 2026 split-year mileage calculator", () => {
  it("computes Jan-Jun (72.5c) and Jul-Dec (76c) mileage deductions accurately", () => {
    const res = evaluateScheduleC({
      grossReceipts: 18_500,
      firstHalfMiles: 2_000,
      secondHalfMiles: 3_000,
      otherExpenses: 1_200,
      flags: noFlags,
    });
    assert.equal(res.firstHalfMileageDeduction, 1_450);
    assert.equal(res.secondHalfMileageDeduction, 2_280);
    assert.equal(res.totalMileageDeduction, 3_730);
    assert.equal(res.totalExpenses, 4_930);
    assert.equal(res.netProfitOrLoss, 13_570);
    assert.equal(res.inScope, true);
    assert.deepEqual(res.reasonsOutOfScope, []);
  });

  it("marks a net loss as out of scope", () => {
    const res = evaluateScheduleC({
      grossReceipts: 2_000,
      firstHalfMiles: 4_000,
      secondHalfMiles: 0,
      otherExpenses: 0,
      flags: noFlags,
    });
    assert.equal(res.netProfitOrLoss, -900);
    assert.equal(res.inScope, false);
    assert.match(res.reasonsOutOfScope[0] ?? "", /net loss/i);
  });

  it("marks expenses over $50,000 and selected out-of-scope triggers", () => {
    const res = evaluateScheduleC({
      grossReceipts: 60_000,
      firstHalfMiles: 0,
      secondHalfMiles: 0,
      otherExpenses: 50_001,
      flags: { ...noFlags, inventoryOrCogs: true, homeOffice: true },
    });
    assert.equal(res.inScope, false);
    assert.equal(res.reasonsOutOfScope.length, 3);
  });
});
