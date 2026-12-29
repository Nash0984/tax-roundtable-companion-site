import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  determineFilingStatus,
  EMPTY_FILING_STATUS_INPUT,
} from "./filing-status-tree";

describe("filing status decision tree", () => {
  it("returns Married Filing Jointly when married and filing together", () => {
    const result = determineFilingStatus({
      ...EMPTY_FILING_STATUS_INPUT,
      marriedAtYearEnd: "yes",
      fileJointly: "yes",
    });
    assert.equal(result?.status, "Married Filing Jointly");
    assert.match(result?.reason ?? "", /spouse died during the tax year/i);
  });

  it("returns Head of Household under the considered-unmarried MFS rule", () => {
    const result = determineFilingStatus({
      ...EMPTY_FILING_STATUS_INPUT,
      marriedAtYearEnd: "yes",
      fileJointly: "no",
      livedApartLast6Months: "yes",
      spouseIsNonresidentAlien: "no",
      hasHohQualifyingPerson: "yes",
      paidOverHalfHomeCost: "yes",
    });
    assert.equal(result?.status, "Head of Household");
    assert.match(result?.reason ?? "", /considered unmarried/i);
    assert.match((result?.notes ?? []).join(" "), /Form 13614-C/);
    assert.match((result?.notes ?? []).join(" "), /Form 8867 does not apply/i);
  });

  it("returns Head of Household for nonresident alien spouse exception", () => {
    const result = determineFilingStatus({
      ...EMPTY_FILING_STATUS_INPUT,
      marriedAtYearEnd: "yes",
      fileJointly: "no",
      livedApartLast6Months: "no",
      spouseIsNonresidentAlien: "yes",
      hasHohQualifyingPerson: "yes",
      paidOverHalfHomeCost: "yes",
    });
    assert.equal(result?.status, "Head of Household");
    assert.match(result?.reason ?? "", /nonresident alien/i);
  });

  it("returns Head of Household when unmarried with a qualifying person", () => {
    const result = determineFilingStatus({
      ...EMPTY_FILING_STATUS_INPUT,
      marriedAtYearEnd: "no",
      spouseDiedInPrior2Years: "no",
      hasHohQualifyingPerson: "yes",
      paidOverHalfHomeCost: "yes",
    });
    assert.equal(result?.status, "Head of Household");
    assert.match((result?.notes ?? []).join(" "), /Form 13614-C/);
    assert.match((result?.notes ?? []).join(" "), /Form 8867 does not apply/i);
  });

  it("returns Married Filing Separately when exceptions are not met", () => {
    const result = determineFilingStatus({
      ...EMPTY_FILING_STATUS_INPUT,
      marriedAtYearEnd: "yes",
      fileJointly: "no",
      livedApartLast6Months: "no",
      spouseIsNonresidentAlien: "no",
    });
    assert.equal(result?.status, "Married Filing Separately");
  });

  it("returns Qualifying Surviving Spouse when eligible within 2 prior years", () => {
    const result = determineFilingStatus({
      ...EMPTY_FILING_STATUS_INPUT,
      marriedAtYearEnd: "no",
      spouseDiedInPrior2Years: "yes",
      hasQualifyingChildDependentForQss: "yes",
      paidOverHalfHomeCost: "yes",
    });
    assert.equal(result?.status, "Qualifying Surviving Spouse");
  });

  it("returns Single when unmarried without qualifying person", () => {
    const result = determineFilingStatus({
      ...EMPTY_FILING_STATUS_INPUT,
      marriedAtYearEnd: "no",
      spouseDiedInPrior2Years: "no",
      hasHohQualifyingPerson: "no",
    });
    assert.equal(result?.status, "Single");
  });
});
