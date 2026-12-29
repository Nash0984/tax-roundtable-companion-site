export type AnnuityStartPeriod =
  | "after-1997"
  | "nov-1996-to-1997"
  | "on-or-before-nov-18-1996";

export type AnnuityPlanType = "single" | "joint";

export type SimplifiedMethodTable = "table-1" | "table-2" | "pre-nov-1996-table-1";

export interface SimplifiedMethodInput {
  startPeriod: AnnuityStartPeriod;
  /** Used only when `startPeriod` is `"after-1997"`. Notice 98-2 requires Table 1 for Nov 19, 1996 through 1997. */
  planType: AnnuityPlanType;
  /** Primary annuitant age, or combined ages when `startPeriod === "after-1997" && planType === "joint"`. */
  ageAtStart: number;
  /** Form 1099-R Box 1 gross distribution for the year. */
  grossDistribution: number;
  /** Form 1099-R Box 9b total employee contributions (investment in the contract). */
  planCost: number;
  /** Tax-free amounts recovered in prior years. */
  previouslyRecovered: number;
  /** Number of monthly payments received during the tax year (1 to 12). */
  monthsPaid: number;
  /** Optional explicit flag for joint after-1997 annuities when the primary annuitant was age 75+ at start. */
  primaryAge75OrOlder?: boolean;
  /** Optional primary annuitant age at start date for joint after-1997 annuities. */
  primaryAnnuitantAge?: number;
}

export interface SimplifiedMethodResult {
  tableUsed: SimplifiedMethodTable;
  expectedPayments: number;
  monthlyTaxFree: number;
  annualAllowance: number;
  remainingBeforeThisYear: number;
  taxFreeThisYear: number;
  taxableAmount: number;
  totalRecoveredAfterThisYear: number;
  remainingCostAfterThisYear: number;
  costFullyRecoveredBeforeYear: boolean;
  costFullyRecoveredThisYear: boolean;
  showAge75GuaranteeWarning: boolean;
  showPre1997Caution: boolean;
}

function roundCents(value: number): number {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function nonNegative(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

export function expectedMonthlyPayments(
  startPeriod: AnnuityStartPeriod,
  planType: AnnuityPlanType,
  ageAtStart: number,
): { tableUsed: SimplifiedMethodTable; expectedPayments: number } {
  const age = Math.floor(Number.isFinite(ageAtStart) ? ageAtStart : 0);

  if (startPeriod === "on-or-before-nov-18-1996") {
    const expectedPayments =
      age <= 55 ? 300 : age <= 60 ? 260 : age <= 65 ? 240 : age <= 70 ? 170 : 120;
    return { tableUsed: "pre-nov-1996-table-1", expectedPayments };
  }

  if (startPeriod === "after-1997" && planType === "joint") {
    const expectedPayments =
      age <= 110 ? 410 : age <= 120 ? 360 : age <= 130 ? 310 : age <= 140 ? 260 : 210;
    return { tableUsed: "table-2", expectedPayments };
  }

  const expectedPayments =
    age <= 55 ? 360 : age <= 60 ? 310 : age <= 65 ? 260 : age <= 70 ? 210 : 160;
  return { tableUsed: "table-1", expectedPayments };
}

/**
 * Calculates the tax-free and taxable portions of a qualified pension or annuity
 * under the IRS Form 1040 Simplified Method Worksheet (Pub. 575, Notice 98-2).
 */
export function calculateSimplifiedMethod(
  input: SimplifiedMethodInput,
): SimplifiedMethodResult {
  const grossDistribution = roundCents(nonNegative(input.grossDistribution));
  const planCost = roundCents(nonNegative(input.planCost));
  const previouslyRecovered = roundCents(nonNegative(input.previouslyRecovered));
  const safeMonths = Math.min(
    12,
    Math.max(1, Math.floor(Number.isFinite(input.monthsPaid) ? input.monthsPaid : 12)),
  );
  const age = Math.floor(Number.isFinite(input.ageAtStart) ? input.ageAtStart : 0);

  const { tableUsed, expectedPayments } = expectedMonthlyPayments(
    input.startPeriod,
    input.planType,
    age,
  );

  const monthlyTaxFree = roundCents(planCost / expectedPayments);
  const annualAllowance = roundCents(monthlyTaxFree * safeMonths);
  const remainingBeforeThisYear = roundCents(Math.max(0, planCost - previouslyRecovered));
  const taxFreeThisYear = roundCents(
    Math.min(annualAllowance, remainingBeforeThisYear, grossDistribution),
  );
  const taxableAmount = roundCents(Math.max(0, grossDistribution - taxFreeThisYear));
  const totalRecoveredAfterThisYear = roundCents(previouslyRecovered + taxFreeThisYear);
  const remainingCostAfterThisYear = roundCents(
    Math.max(0, planCost - totalRecoveredAfterThisYear),
  );

  const costFullyRecoveredBeforeYear = remainingBeforeThisYear === 0;
  const costFullyRecoveredThisYear =
    remainingBeforeThisYear > 0 && remainingCostAfterThisYear === 0;
  const showAge75GuaranteeWarning =
    input.startPeriod === "after-1997" && input.planType === "joint"
      ? typeof input.primaryAge75OrOlder === "boolean"
        ? input.primaryAge75OrOlder
        : typeof input.primaryAnnuitantAge === "number" && Number.isFinite(input.primaryAnnuitantAge)
          ? Math.floor(input.primaryAnnuitantAge) >= 75
          : false
      : age >= 75;

  return {
    tableUsed,
    expectedPayments,
    monthlyTaxFree,
    annualAllowance,
    remainingBeforeThisYear,
    taxFreeThisYear,
    taxableAmount,
    totalRecoveredAfterThisYear,
    remainingCostAfterThisYear,
    costFullyRecoveredBeforeYear,
    costFullyRecoveredThisYear,
    showAge75GuaranteeWarning,
    showPre1997Caution: input.startPeriod === "on-or-before-nov-18-1996",
  };
}
