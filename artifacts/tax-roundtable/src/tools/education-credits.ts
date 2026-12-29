export interface EducationCreditParams {
  aotcMax: number;
  aotcRefundableMax: number;
  llcMax: number;
  phaseoutSingleStart: number;
  phaseoutSingleEnd: number;
  phaseoutJointStart: number;
  phaseoutJointEnd: number;
}

export const DEFAULT_EDUCATION_PARAMS_2026: EducationCreditParams = {
  aotcMax: 2500,
  aotcRefundableMax: 1000,
  llcMax: 2000,
  phaseoutSingleStart: 80000,
  phaseoutSingleEnd: 90000,
  phaseoutJointStart: 160000,
  phaseoutJointEnd: 180000,
};

export type EducationFilingStatus = "single" | "joint" | "mfs";

export interface EducationCreditInput {
  filingStatus: EducationFilingStatus;
  magi: number;
  qualifiedExpenses: number;
  atLeastHalfTimeFirst4Years: boolean;
  hasDegreeProgram: boolean;
  noPrior4YearsAotc: boolean;
  noFelonyDrugConviction: boolean;
  hasWorkValidSsn: boolean;
}

export interface EducationCreditEstimate {
  mfsBlocked: boolean;
  aotcEligible: boolean;
  aotcReasonsBlocked: string[];
  aotcTotal: number;
  aotcRefundable: number;
  aotcNonrefundable: number;
  llcTotal: number;
  phaseoutFactor: number;
  recommended: "aotc" | "llc" | "none";
  ssnNote: string;
}

/** Parses a DB phaseout string like "$80,000 to $90,000" into numeric start/end bounds. */
export function parseDollarRange(
  text: string | undefined,
  fallback: [number, number],
): [number, number] {
  if (!text) return fallback;
  const matches = text.match(/\$?\s*([\d,]+(?:\.\d+)?)/g);
  if (!matches || matches.length < 2) return fallback;
  const start = Number(matches[0].replace(/[^0-9.]/g, ""));
  const end = Number(matches[1].replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return fallback;
  return [start, end];
}

function roundCents(value: number): number {
  return Math.round(value * 100) / 100;
}

export function estimateEducationCredits(
  input: EducationCreditInput,
  params: EducationCreditParams = DEFAULT_EDUCATION_PARAMS_2026,
): EducationCreditEstimate {
  const expenses = Math.max(0, Number.isFinite(input.qualifiedExpenses) ? input.qualifiedExpenses : 0);
  const magi = Math.max(0, Number.isFinite(input.magi) ? input.magi : 0);
  const ssnNote = input.hasWorkValidSsn
    ? "Check /prwora/ rules for the refundable part of AOTC if status limits apply."
    : "From 2026, the filer (or one spouse on a joint return) and any dependent student need an SSN valid for work by the return due date for education credits.";

  if (input.filingStatus === "mfs") {
    return {
      mfsBlocked: true,
      aotcEligible: false,
      aotcReasonsBlocked: ["Married Filing Separately cannot claim AOTC or LLC."],
      aotcTotal: 0,
      aotcRefundable: 0,
      aotcNonrefundable: 0,
      llcTotal: 0,
      phaseoutFactor: 0,
      recommended: "none",
      ssnNote,
    };
  }

  const start = input.filingStatus === "joint" ? params.phaseoutJointStart : params.phaseoutSingleStart;
  const end = input.filingStatus === "joint" ? params.phaseoutJointEnd : params.phaseoutSingleEnd;
  const span = Math.max(1, end - start);
  const phaseoutFactor = magi <= start ? 1 : magi >= end ? 0 : (end - magi) / span;

  const aotcReasonsBlocked: string[] = [];
  if (!input.atLeastHalfTimeFirst4Years) {
    aotcReasonsBlocked.push("Not enrolled at least half-time or already finished 4 years of college.");
  }
  if (!input.hasDegreeProgram) {
    aotcReasonsBlocked.push("Not pursuing a degree or other recognized education credential.");
  }
  if (!input.noPrior4YearsAotc) {
    aotcReasonsBlocked.push("AOTC was already claimed for 4 tax years for this student.");
  }
  if (!input.noFelonyDrugConviction) {
    aotcReasonsBlocked.push("Student had a felony drug conviction by the end of the tax year.");
  }
  if (!input.hasWorkValidSsn) {
    aotcReasonsBlocked.push("Missing an SSN valid for work issued by the return due date (2026 rule).");
  }

  const aotcEligible = aotcReasonsBlocked.length === 0;
  // AOTC: 100% of first $2,000 + 25% of next $2,000 (capped at params.aotcMax).
  const rawAotc = Math.min(
    params.aotcMax,
    Math.min(expenses, 2000) + Math.max(0, Math.min(expenses, 4000) - 2000) * 0.25,
  );
  const aotcTotal = aotcEligible ? roundCents(rawAotc * phaseoutFactor) : 0;
  const aotcRefundable = aotcEligible
    ? roundCents(Math.min(params.aotcRefundableMax * phaseoutFactor, aotcTotal * 0.4))
    : 0;
  const aotcNonrefundable = roundCents(Math.max(0, aotcTotal - aotcRefundable));

  // LLC: 20% of up to $10,000 qualified expenses (capped at params.llcMax), never refundable.
  const rawLlc = Math.min(params.llcMax, Math.min(expenses, 10000) * 0.2);
  const llcTotal = input.hasWorkValidSsn ? roundCents(rawLlc * phaseoutFactor) : 0;

  const recommended =
    aotcTotal === 0 && llcTotal === 0 ? "none" : aotcTotal >= llcTotal ? "aotc" : "llc";

  return {
    mfsBlocked: false,
    aotcEligible,
    aotcReasonsBlocked,
    aotcTotal,
    aotcRefundable,
    aotcNonrefundable,
    llcTotal,
    phaseoutFactor: roundCents(phaseoutFactor),
    recommended,
    ssnNote,
  };
}
