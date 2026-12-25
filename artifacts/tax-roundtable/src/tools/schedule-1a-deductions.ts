// The four deductions on Schedule 1-A (Form 1040), tax years 2025 to 2028.
// Source: https://www.irs.gov/pub/irs-pdf/f1040s1a.pdf

export type Schedule1AFilingStatus = "single" | "joint" | "separate";

export interface Schedule1AInput {
  filingStatus: Schedule1AFilingStatus;
  modifiedAgi: number;
  tips: number;
  overtimePremium: number;
  carLoanInterest: number;
  peopleAge65: number;
}

export interface Schedule1ADeductions {
  tips: number;
  overtime: number;
  carLoanInterest: number;
  seniors: number;
  total: number;
}

const amount = (value: number) => (Number.isFinite(value) ? Math.max(0, value) : 0);

/** Lines 10 to 13, 18 to 21 and 27 to 30: a set cut for each $1,000 over the threshold. */
function reduceBySteps(
  claimed: number,
  over: number,
  cutPerThousand: number,
  round: (steps: number) => number,
): number {
  return Math.max(0, claimed - round(amount(over) / 1000) * cutPerThousand);
}

export function schedule1ADeductions(input: Schedule1AInput): Schedule1ADeductions {
  const joint = input.filingStatus === "joint";
  // Tips, overtime and the senior deduction need a joint return if married. Car loan interest does not.
  const allowed = input.filingStatus !== "separate";
  const agi = amount(input.modifiedAgi);

  const tips = allowed
    ? reduceBySteps(Math.min(25_000, amount(input.tips)), agi - (joint ? 300_000 : 150_000), 100, Math.floor)
    : 0;
  const overtime = allowed
    ? reduceBySteps(
        Math.min(joint ? 25_000 : 12_500, amount(input.overtimePremium)),
        agi - (joint ? 300_000 : 150_000),
        100,
        Math.floor,
      )
    : 0;
  const carLoanInterest = reduceBySteps(
    Math.min(10_000, amount(input.carLoanInterest)),
    agi - (joint ? 200_000 : 100_000),
    200,
    Math.ceil,
  );
  // Line 35 is worked out once, then entered for each spouse who is 65 or older (lines 36a and 36b).
  const perSenior = Math.max(0, 6_000 - amount(agi - (joint ? 150_000 : 75_000)) * 0.06);
  const seniors = allowed ? Math.min(joint ? 2 : 1, amount(input.peopleAge65)) * perSenior : 0;

  return { tips, overtime, carLoanInterest, seniors, total: tips + overtime + carLoanInterest + seniors };
}
