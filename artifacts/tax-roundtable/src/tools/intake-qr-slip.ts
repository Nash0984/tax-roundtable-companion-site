/** Zero-PII Form 13614-C intake and quality review workpaper slip (Tool C3). */

export interface IntakeSituationFlags {
  standardWagesInterestSs: boolean;
  scheduleCGig: boolean;
  capitalGainsBrokerage: boolean;
  hsaOrMarketplace1095A: boolean;
  foreignStudent1040NR: boolean;
  militaryMoveOrCombat: boolean;
  claimingRefundableCreditsOrHoh: boolean;
  itinOrMixedStatus: boolean;
  priorYearOrAmended: boolean;
}

export interface IntakeQrSlipContext {
  taxYear?: number;
  scheduleCExpenseLimit?: number;
  militaryH1Cents?: number;
  militaryH2Cents?: number;
}

export const EMPTY_INTAKE_FLAGS: IntakeSituationFlags = {
  standardWagesInterestSs: true,
  scheduleCGig: false,
  capitalGainsBrokerage: false,
  hsaOrMarketplace1095A: false,
  foreignStudent1040NR: false,
  militaryMoveOrCombat: false,
  claimingRefundableCreditsOrHoh: false,
  itinOrMixedStatus: false,
  priorYearOrAmended: false,
};

export interface IntakeQrSlip {
  certifications: string[];
  documentsNeeded: string[];
  qrCheckpoints: string[];
  workpaperText: string;
}

export function buildIntakeQrSlip(
  flags: IntakeSituationFlags,
  context: IntakeQrSlipContext = {},
): IntakeQrSlip {
  const taxYear = context.taxYear ?? 2026;
  const scheduleCExpenseLimit = context.scheduleCExpenseLimit ?? 50_000;
  const militaryH1Cents = context.militaryH1Cents ?? 20.5;
  const militaryH2Cents = context.militaryH2Cents ?? 23.5;

  const certs = new Set<string>();
  const docs = new Set<string>([
    "Photo ID for filer (and spouse if joint)",
    "Original SSN cards or ITIN letters for everyone on the return",
    "Completed Form 13614-C intake sheet",
  ]);
  const checkpoints = new Set<string>([
    "Verify names, dates of birth, and SSN/ITINs match source cards (Form 13614-C).",
    "Confirm quality reviewer is different from preparer (Pub. 5101 separation of duties).",
    "Confirm direct deposit routing/account numbers directly on screen before e-file.",
    "Check page 1 Form 1040 citizenship/work question is answered by the filer (not guessed).",
  ]);

  if (flags.standardWagesInterestSs) {
    certs.add("Basic");
    docs.add("All Forms W-2, 1099-INT, 1099-R, and SSA-1099");
  }
  if (flags.scheduleCGig) {
    certs.add("Advanced");
    docs.add("Forms 1099-NEC / 1099-K and cash income log");
    docs.add(`Split-year ${taxYear} business mileage (Jan-Jun and Jul-Dec separately) and expense list`);
    checkpoints.add(
      `Verify Schedule C has no net loss, no inventory/home office/employees, and expenses <= $${scheduleCExpenseLimit.toLocaleString("en-US")}.`,
    );
  }
  if (flags.capitalGainsBrokerage) {
    certs.add("Advanced");
    docs.add("Form 1099-B / consolidated brokerage statement with basis");
    checkpoints.add("Confirm wash sales, basis reporting, and no out-of-scope transactions.");
  }
  if (flags.hsaOrMarketplace1095A) {
    certs.add("Advanced");
    docs.add("Form 1095-A (Marketplace coverage) and Forms 1099-SA / 5498-SA (HSA)");
    checkpoints.add(
      taxYear >= 2026
        ? `Reconcile Form 8962 completely (no APTC repayment cap for ${taxYear}; check 400% FPL cliff).`
        : `Reconcile Form 8962 completely for ${taxYear} (check APTC repayment cap and 400% FPL cliff).`,
    );
  }
  if (flags.foreignStudent1040NR) {
    certs.add("Foreign Student / Scholar");
    docs.add("Passport, visa stamp, I-20 / DS-2019, and U.S. entry/exit dates");
    docs.add("Form 1042-S (if received) and prior-year Form 8843 / 1040-NR");
    checkpoints.add("Run Substantial Presence Test before choosing Form 1040 vs. Form 1040-NR (F, J, M, or Q visas only for VITA).");
  }
  if (flags.militaryMoveOrCombat) {
    certs.add("Military");
    docs.add("Military W-2 (check Box 12 code Q) and PCS moving orders/receipts if applicable");
    checkpoints.add(
      `Check ${taxYear} moving mileage rates (${militaryH1Cents}c Jan-Jun, ${militaryH2Cents}c Jul-Dec).`,
    );
  }
  if (flags.claimingRefundableCreditsOrHoh) {
    certs.add(certs.size === 0 ? "Basic" : [...certs][0]!);
    docs.add("Childcare provider statement, Form 1098-T + tuition receipts (if AOTC), residency records");
    checkpoints.add(
      "Refundable credits / HoH interview check (Pub. 4012 & Form 13614-C): confirm relationship, residency (>6 months), support, and prior disallowance (Form 8862). Paid-preparer Form 8867 is not filed by VITA/TCE sites.",
    );
    checkpoints.add("Confirm every claim matches filer answers on Form 13614-C; document any clarifying questions asked.");
  }
  if (flags.itinOrMixedStatus) {
    docs.add("Current ITIN CP565 letter or Form W-7 identity documents (route to CAA if new/renewing)");
    checkpoints.add("Use /prwora/ checker for T.D. 10064 refundable credit rules; confirm current Schedule 3-A filing status before filing.");
    checkpoints.add("Never copy or store immigration documents; give bilingual EN/ES greeter card if helpful.");
  }
  if (flags.priorYearOrAmended) {
    certs.add("Advanced");
    docs.add("IRS Wage & Income transcript (if missing forms) and prior filed return copy (for 1040-X)");
    checkpoints.add("Check 3-year refund claim deadline under IRC 6511 before preparing a prior-year return.");
  }

  if (certs.size === 0) certs.add("Basic");
  const certifications = [...certs];
  const documentsNeeded = [...docs];
  const qrCheckpoints = [...checkpoints];

  const workpaperText = [
    "VITA/TCE Intake & QR Workpaper Slip (ZERO PII: do not add names, SSNs, or account numbers)",
    `Required certification tier: ${certifications.join(", ")}`,
    "",
    "Documents to verify:",
    ...documentsNeeded.map((d) => `[ ] ${d}`),
    "",
    "Quality Review & Pub. 4012 checkpoints:",
    ...qrCheckpoints.map((c) => `[ ] ${c}`),
  ].join("\n");

  return { certifications, documentsNeeded, qrCheckpoints, workpaperText };
}
