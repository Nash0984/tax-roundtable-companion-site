import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildIntakeQrSlip, EMPTY_INTAKE_FLAGS } from "./intake-qr-slip";

describe("Form 13614-C intake / QR workpaper slip", () => {
  it("defaults to Basic certification for standard wages/interest/SS", () => {
    const slip = buildIntakeQrSlip(EMPTY_INTAKE_FLAGS);
    assert.deepEqual(slip.certifications, ["Basic"]);
    assert.ok(slip.workpaperText.includes("ZERO PII"));
  });

  it("escalates to Advanced, Foreign Student, and Military when selected", () => {
    const slip = buildIntakeQrSlip(
      {
        ...EMPTY_INTAKE_FLAGS,
        scheduleCGig: true,
        foreignStudent1040NR: true,
        militaryMoveOrCombat: true,
        claimingRefundableCreditsOrHoh: true,
        itinOrMixedStatus: true,
      },
      { taxYear: 2027, scheduleCExpenseLimit: 55_000, militaryH1Cents: 21, militaryH2Cents: 24 },
    );
    assert.ok(slip.certifications.includes("Advanced"));
    assert.ok(slip.certifications.includes("Foreign Student / Scholar"));
    assert.ok(slip.certifications.includes("Military"));
    assert.ok(slip.qrCheckpoints.some((c) => /not filed by VITA\/TCE/.test(c)));
    assert.ok(slip.qrCheckpoints.some((c) => /\$55,000/.test(c)));
    assert.ok(slip.qrCheckpoints.some((c) => /prwora|T\.D\. 10064/.test(c)));
    assert.ok(slip.documentsNeeded.some((d) => /2027.*Jan-Jun and Jul-Dec/.test(d)));
  });

  it("handles all flags false gracefully with Basic fallback", () => {
    const slip = buildIntakeQrSlip({
      ...EMPTY_INTAKE_FLAGS,
      standardWagesInterestSs: false,
    });
    assert.deepEqual(slip.certifications, ["Basic"]);
  });
});
