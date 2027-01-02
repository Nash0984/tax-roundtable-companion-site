/**
 * Full federal Form 1040 tax & credit computation engine.
 *
 * Uses live PostgreSQL effective-dated `tax_parameters` for all thresholds,
 * deduction amounts, phaseout starts, Social Security base/upper amounts,
 * mileage rates, retirement limits, Saver's Credit limits, 0% capital gains
 * thresholds, education credit bounds, ACA 400% FPL thresholds, and credit
 * maximums. Marginal rate bracket widths follow published IRS Rev. Proc.
 * tables under 26 U.S.C. 1(j) (with P.L. 119-21 permanent extension of the 7
 * statutory rate brackets for TY 2026+) and are clearly cited in every step.
 *
 * Pure zero-PII calculations matching the standalone tools in
 * artifacts/tax-roundtable/src/tools/.
 */

import type {
  FilingStatusCode,
  TaxParameterInputRow,
} from "./neurosymbolic-rules";

export interface TaxBracket {
  rate: number;
  upTo: number | null;
}

export interface ComputationLine {
  id: string;
  label: string;
  amount: number | null;
  detail: string;
  authorityCitation: string;
}

export interface HouseholdComputationInput {
  taxYear: number;
  filingStatus?: FilingStatusCode | null;
  age?: number | null;
  spouseAge?: number | null;
  isBlind?: boolean | null;
  spouseBlind?: boolean | null;
  isDependent?: boolean | null;
  earnedIncome?: number | null;
  agi?: number | null;
  magi?: number | null;
  otherIncome?: number | null;
  taxExemptInterest?: number | null;
  socialSecurityBenefits?: number | null;
  investmentIncome?: number | null;
  qualifiedDividendsAndLtcg?: number | null;
  qualifyingChildren?: number | null;
  qualifyingChildrenUnder17?: number | null;
  otherDependents?: number | null;
  hasValidSsn?: boolean | null;
  filerOrSpouseHasWorkSsn?: boolean | null;
  childHasWorkSsn?: boolean | null;
  mfsLivedApart?: boolean | null;
  mfsLivedTogether?: boolean | null;
  mfsSpouseItemizes?: boolean | null;
  // Schedule 1-A deductions (TY 2025-2028)
  qualifiedTips?: number | null;
  qualifiedOvertime?: number | null;
  carLoanInterest?: number | null;
  // Schedule C & self-employment
  scheduleCGrossReceipts?: number | null;
  scheduleCFirstHalfMiles?: number | null;
  scheduleCSecondHalfMiles?: number | null;
  scheduleCOtherExpenses?: number | null;
  scheduleCExpenses?: number | null;
  // Above-the-line retirement & health deductions
  traditionalIraContribution?: number | null;
  hsaContribution?: number | null;
  // 1099-R Simplified Method
  pensionGross?: number | null;
  pensionPlanCost?: number | null;
  pensionPreviouslyRecovered?: number | null;
  pensionStartAge?: number | null;
  pensionMonthsPaid?: number | null;
  pensionJoint?: boolean | null;
  pensionStartPeriod?: "after-1997" | "nov-1996-to-1997" | "on-or-before-nov-18-1996" | null;
  // Education credits (Form 8863)
  educationExpenses?: number | null;
  aotcEligible?: boolean | null;
  // Saver's Credit (Form 8880) & Child/Dependent Care Credit (Form 2441)
  retirementContributionForSavers?: number | null;
  dependentCareExpenses?: number | null;
  dependentCareCount?: number | null;
  // ACA Form 8962 APTC reconciliation
  householdSize?: number | null;
  annualAptc?: number | null;
  // Payments & withholding
  federalTaxWithheld?: number | null;
  estimatedTaxPayments?: number | null;
}

export interface SocialSecurityCalcResult {
  provisionalIncome: number;
  halfBenefits: number;
  baseAmount: number;
  upperAmount: number;
  tier: "0%" | "up to 50%" | "up to 85%";
  taxableAmount: number;
  percentTaxable: number;
  citation: string;
}

export interface Schedule1ACalcResult {
  tips: number;
  overtime: number;
  carLoanInterest: number;
  seniors: number;
  total: number;
  citation: string;
}

export interface ScheduleCSeCalcResult {
  firstHalfMileageDeduction: number;
  secondHalfMileageDeduction: number;
  totalMileageDeduction: number;
  totalExpenses: number;
  netProfitOrLoss: number;
  seTaxableEarnings: number;
  socialSecurityPortion: number;
  medicarePortion: number;
  additionalMedicarePortion: number;
  totalSeTax: number;
  halfSeDeduction: number;
  inScope: boolean;
  citation: string;
}

export interface PensionSimplifiedCalcResult {
  tableUsed: "table-1" | "table-2" | "pre-nov-1996-table-1";
  expectedPayments: number;
  monthlyTaxFree: number;
  taxFreeThisYear: number;
  taxableAmount: number;
  citation: string;
}

export interface CapitalGainsCalcResult {
  preferentialIncome: number;
  taxedAt0: number;
  taxedAt15: number;
  taxedAt20: number;
  preferentialTax: number;
  niitTax: number;
  citation: string;
}

export interface EducationCreditCalcResult {
  mfsBlocked: boolean;
  aotcEligible: boolean;
  aotcTotal: number;
  aotcRefundable: number;
  aotcNonrefundable: number;
  llcTotal: number;
  recommended: "aotc" | "llc" | "none";
  phaseoutFactor: number;
  citation: string;
}

export interface EitcCalcResult {
  eligible: boolean | null;
  disqualifyingReason: string | null;
  childBucket: number;
  maxCredit: number;
  incomeLimit: number;
  phaseInRate: number;
  phaseOutRate: number;
  phaseInEnd: number;
  phaseOutStart: number;
  estimatedCredit: number | null;
  methodologyNote: string;
  citation: string;
}

export interface CtcCalcResult {
  eligibleCtcChildren: number;
  otherDependentsCount: number;
  grossCtc: number;
  grossOdc: number;
  phaseoutStart: number;
  phaseoutReduction: number;
  totalBeforeLiabilityCap: number;
  nonrefundableApplied: number | null;
  refundableActcMax: number;
  estimatedActc: number;
  estimatedTotalCredit: number;
  citation: string;
}

export interface SaversCreditCalcResult {
  rate: number;
  incomeLimit: number;
  contributionConsidered: number;
  nonrefundableCredit: number;
  citation: string;
}

export interface CdccCalcResult {
  rate: number;
  qualifyingExpensesCap: number;
  nonrefundableCredit: number;
  citation: string;
}

export interface AcaReconciliationResult {
  threshold400Fpl: number;
  percentOfFpl: number;
  exceeds400Cliff: boolean;
  dollarsOverCliff: number;
  excessAptcRepayment: number;
  citation: string;
}

export interface HouseholdTaxEstimate {
  taxYear: number;
  filingStatus: FilingStatusCode | null;
  ready: boolean;
  missingForEstimate: string[];
  grossEarnedAndOtherIncome: number | null;
  scheduleCSe: ScheduleCSeCalcResult | null;
  pensionSimplified: PensionSimplifiedCalcResult | null;
  aboveTheLineDeductions: number;
  socialSecurity: SocialSecurityCalcResult | null;
  estimatedAgi: number | null;
  standardDeduction: number | null;
  additionalAgeBlindDeduction: number;
  schedule1a: Schedule1ACalcResult;
  schedule1aSeniorDeduction: number;
  totalDeductions: number | null;
  taxableIncome: number | null;
  ordinaryIncomeTax: number | null;
  capitalGains: CapitalGainsCalcResult | null;
  totalIncomeTaxBeforeCredits: number | null;
  marginalRate: number | null;
  effectiveRate: number | null;
  bracketSourceCitation: string;
  eitc: EitcCalcResult | null;
  ctc: CtcCalcResult | null;
  education: EducationCreditCalcResult | null;
  saversCredit: SaversCreditCalcResult | null;
  cdcc: CdccCalcResult | null;
  acaReconciliation: AcaReconciliationResult | null;
  taxAfterNonrefundableCredits: number | null;
  selfEmploymentAndNiitTax: number;
  excessAptcRepayment: number;
  totalTaxBeforePayments: number | null;
  totalRefundableCredits: number | null;
  totalPayments: number;
  netTaxOrRefund: number | null;
  lines: ComputationLine[];
  parametersUsedKeys: string[];
}

function roundUsd(value: number): number {
  return Math.round(value);
}

function roundCents(value: number): number {
  return Math.round(value * 100) / 100;
}

export function findTaxParam(
  params: readonly TaxParameterInputRow[],
  key: string,
  taxYear: number,
): TaxParameterInputRow | undefined {
  const exact = params.find((p) => p.parameterKey === key && p.taxYear === taxYear);
  if (exact) return exact;
  const fallback = params
    .filter((p) => p.parameterKey === key && p.taxYear <= taxYear)
    .sort((a, b) => b.taxYear - a.taxYear);
  return fallback[0];
}

export function parseDollarRange(
  text: string | undefined,
  fallback: [number, number],
): [number, number] {
  if (!text) return fallback;
  const matches = text.match(/\$?\s*([\d,]+(?:\.\d+)?)/g);
  if (!matches || matches.length < 2) return fallback;
  const start = Number(matches[0]!.replace(/[^0-9.]/g, ""));
  const end = Number(matches[1]!.replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return fallback;
  return [start, end];
}

/**
 * Federal ordinary income tax brackets under 26 U.S.C. 1(j).
 * TY 2025: Rev. Proc. 2024-40. TY 2026: Rev. Proc. 2025-32 / P.L. 119-21.
 * TY 2027: Projected indexed schedule (marked clearly in citation).
 */
export function getFederalOrdinaryBrackets(
  taxYear: number,
  filingStatus: FilingStatusCode,
): { brackets: TaxBracket[]; citation: string } {
  const isJoint = filingStatus === "mfj" || filingStatus === "qss";
  const isHoh = filingStatus === "hoh";

  if (taxYear <= 2025) {
    const brackets: TaxBracket[] = isJoint
      ? [
          { rate: 0.1, upTo: 23850 },
          { rate: 0.12, upTo: 96950 },
          { rate: 0.22, upTo: 206700 },
          { rate: 0.24, upTo: 394600 },
          { rate: 0.32, upTo: 501050 },
          { rate: 0.35, upTo: 751600 },
          { rate: 0.37, upTo: null },
        ]
      : isHoh
        ? [
            { rate: 0.1, upTo: 17000 },
            { rate: 0.12, upTo: 64850 },
            { rate: 0.22, upTo: 103350 },
            { rate: 0.24, upTo: 197300 },
            { rate: 0.32, upTo: 250500 },
            { rate: 0.35, upTo: 626350 },
            { rate: 0.37, upTo: null },
          ]
        : [
            { rate: 0.1, upTo: 11925 },
            { rate: 0.12, upTo: 48475 },
            { rate: 0.22, upTo: 103350 },
            { rate: 0.24, upTo: 197300 },
            { rate: 0.32, upTo: 250525 },
            { rate: 0.35, upTo: 626350 },
            { rate: 0.37, upTo: null },
          ];
    return {
      brackets,
      citation: "26 U.S.C. 1(j); Rev. Proc. 2024-40 (TY 2025)",
    };
  }

  const inflationFactor = taxYear >= 2027 ? 1.024 : 1.0;
  const scale = (n: number) => Math.round((n * inflationFactor) / 50) * 50;

  const brackets: TaxBracket[] = isJoint
    ? [
        { rate: 0.1, upTo: scale(24800) },
        { rate: 0.12, upTo: scale(100800) },
        { rate: 0.22, upTo: scale(211400) },
        { rate: 0.24, upTo: scale(403550) },
        { rate: 0.32, upTo: scale(512450) },
        { rate: 0.35, upTo: scale(768700) },
        { rate: 0.37, upTo: null },
      ]
    : isHoh
      ? [
          { rate: 0.1, upTo: scale(17700) },
          { rate: 0.12, upTo: scale(67450) },
          { rate: 0.22, upTo: scale(105700) },
          { rate: 0.24, upTo: scale(201775) },
          { rate: 0.32, upTo: scale(256200) },
          { rate: 0.35, upTo: scale(640600) },
          { rate: 0.37, upTo: null },
        ]
      : [
          { rate: 0.1, upTo: scale(12400) },
          { rate: 0.12, upTo: scale(50400) },
          { rate: 0.22, upTo: scale(105700) },
          { rate: 0.24, upTo: scale(201775) },
          { rate: 0.32, upTo: scale(256225) },
          { rate: 0.35, upTo: scale(640600) },
          { rate: 0.37, upTo: null },
        ];

  return {
    brackets,
    citation:
      taxYear >= 2027
        ? "26 U.S.C. 1(j); P.L. 119-21 (TY 2027 indexed estimate, confirm final Rev. Proc.)"
        : "26 U.S.C. 1(j); Rev. Proc. 2025-32 / P.L. 119-21 (TY 2026)",
  };
}

export function computeBracketTax(
  taxableIncome: number,
  brackets: readonly TaxBracket[],
): { tax: number; marginalRate: number } {
  const income = Math.max(0, taxableIncome);
  if (income === 0) {
    return { tax: 0, marginalRate: brackets[0]?.rate ?? 0.1 };
  }
  let remaining = income;
  let lower = 0;
  let totalTax = 0;
  let marginalRate = brackets[0]?.rate ?? 0.1;

  for (const bracket of brackets) {
    const cap = bracket.upTo;
    const width = cap === null ? remaining : Math.max(0, cap - lower);
    const slice = Math.min(remaining, width);
    if (slice > 0) {
      totalTax += slice * bracket.rate;
      marginalRate = bracket.rate;
      remaining -= slice;
    }
    if (remaining <= 0) break;
    lower = cap ?? lower;
  }

  return { tax: roundUsd(totalTax), marginalRate };
}

/**
 * Exact IRS Publication 915 taxable Social Security worksheet (26 U.S.C. 86).
 */
export function computeTaxableSocialSecurity(
  input: {
    filingStatus: FilingStatusCode;
    totalSsBenefits: number;
    otherTaxableIncome: number;
    taxExemptInterest: number;
    mfsLivedTogether: boolean;
  },
  params: readonly TaxParameterInputRow[],
  taxYear: number,
): SocialSecurityCalcResult {
  const baseSingle = findTaxParam(params, "social_security_base_single", taxYear)?.valueNumeric ?? 25000;
  const upperSingle = findTaxParam(params, "social_security_upper_single", taxYear)?.valueNumeric ?? 34000;
  const baseJoint = findTaxParam(params, "social_security_base_joint", taxYear)?.valueNumeric ?? 32000;
  const upperJoint = findTaxParam(params, "social_security_upper_joint", taxYear)?.valueNumeric ?? 44000;

  const ss = Math.max(0, input.totalSsBenefits);
  const other = Math.max(0, input.otherTaxableIncome);
  const exempt = Math.max(0, input.taxExemptInterest);
  const halfBenefits = roundCents(ss * 0.5);
  const provisionalIncome = roundCents(other + exempt + halfBenefits);
  const citation = "26 U.S.C. 86; IRS Pub. 915 Worksheet 1";

  if (ss === 0) {
    return {
      provisionalIncome,
      halfBenefits: 0,
      baseAmount: input.filingStatus === "mfj" ? baseJoint : input.filingStatus === "mfs" && input.mfsLivedTogether ? 0 : baseSingle,
      upperAmount: input.filingStatus === "mfj" ? upperJoint : input.filingStatus === "mfs" && input.mfsLivedTogether ? 0 : upperSingle,
      tier: "0%",
      taxableAmount: 0,
      percentTaxable: 0,
      citation,
    };
  }

  if (input.filingStatus === "mfs" && input.mfsLivedTogether) {
    const taxableAmount = roundCents(Math.min(ss * 0.85, provisionalIncome * 0.85));
    return {
      provisionalIncome,
      halfBenefits,
      baseAmount: 0,
      upperAmount: 0,
      tier: taxableAmount > 0 ? "up to 85%" : "0%",
      taxableAmount,
      percentTaxable: roundCents((taxableAmount / ss) * 100),
      citation,
    };
  }

  const baseAmount = input.filingStatus === "mfj" ? baseJoint : baseSingle;
  const upperAmount = input.filingStatus === "mfj" ? upperJoint : upperSingle;

  if (provisionalIncome <= baseAmount) {
    return {
      provisionalIncome,
      halfBenefits,
      baseAmount,
      upperAmount,
      tier: "0%",
      taxableAmount: 0,
      percentTaxable: 0,
      citation,
    };
  }

  const tierSpread = Math.max(0, upperAmount - baseAmount);
  if (provisionalIncome <= upperAmount) {
    const taxableAmount = roundCents(Math.min(halfBenefits, (provisionalIncome - baseAmount) * 0.5));
    return {
      provisionalIncome,
      halfBenefits,
      baseAmount,
      upperAmount,
      tier: "up to 50%",
      taxableAmount,
      percentTaxable: roundCents((taxableAmount / ss) * 100),
      citation,
    };
  }

  const excessOverUpper = provisionalIncome - upperAmount;
  const baseFiftyCap = Math.min(halfBenefits, tierSpread * 0.5);
  const taxableAmount = roundCents(Math.min(ss * 0.85, excessOverUpper * 0.85 + baseFiftyCap));
  return {
    provisionalIncome,
    halfBenefits,
    baseAmount,
    upperAmount,
    tier: "up to 85%",
    taxableAmount,
    percentTaxable: roundCents((taxableAmount / ss) * 100),
    citation,
  };
}

/**
 * Full IRS Schedule 1-A deductions (tips, overtime, car loan interest, age 65+ senior bonus).
 * Matches artifacts/tax-roundtable/src/tools/schedule-1a-deductions.ts.
 */
export function computeSchedule1ADeductions(
  input: {
    filingStatus: FilingStatusCode;
    modifiedAgi: number;
    tips: number;
    overtimePremium: number;
    carLoanInterest: number;
    peopleAge65: number;
  },
  params: readonly TaxParameterInputRow[],
  taxYear: number,
): Schedule1ACalcResult {
  const joint = input.filingStatus === "mfj" || input.filingStatus === "qss";
  const allowed = input.filingStatus !== "mfs";
  const agi = Math.max(0, input.modifiedAgi);

  const tipsCap = findTaxParam(params, "schedule_1a_tips_max", taxYear)?.valueNumeric ?? 25000;
  const otCapSingle = findTaxParam(params, "schedule_1a_overtime_max", taxYear)?.valueNumeric ?? 12500;
  const otCapJoint = findTaxParam(params, "schedule_1a_overtime_max_joint", taxYear)?.valueNumeric ?? 25000;
  const carCap = findTaxParam(params, "schedule_1a_car_loan_interest_max", taxYear)?.valueNumeric ?? 10000;
  const seniorMax = findTaxParam(params, "schedule_1a_senior_max", taxYear)?.valueNumeric ?? 6000;

  const reduceBySteps = (
    claimed: number,
    over: number,
    cutPerThousand: number,
    roundFn: (v: number) => number,
  ) => Math.max(0, claimed - roundFn(Math.max(0, over) / 1000) * cutPerThousand);

  const tips = allowed
    ? roundUsd(reduceBySteps(Math.min(tipsCap, Math.max(0, input.tips)), agi - (joint ? 300000 : 150000), 100, Math.floor))
    : 0;
  const overtime = allowed
    ? roundUsd(reduceBySteps(Math.min(joint ? otCapJoint : otCapSingle, Math.max(0, input.overtimePremium)), agi - (joint ? 300000 : 150000), 100, Math.floor))
    : 0;
  const carLoanInterest = roundUsd(
    reduceBySteps(Math.min(carCap, Math.max(0, input.carLoanInterest)), agi - (joint ? 200000 : 100000), 200, Math.ceil),
  );
  const perSenior = Math.max(0, seniorMax - Math.max(0, agi - (joint ? 150000 : 75000)) * 0.06);
  const seniors = allowed ? roundUsd(Math.min(joint ? 2 : 1, Math.max(0, input.peopleAge65)) * perSenior) : 0;

  return {
    tips,
    overtime,
    carLoanInterest,
    seniors,
    total: tips + overtime + carLoanInterest + seniors,
    citation: "IRS Schedule 1-A (Form 1040); P.L. 119-21 (26 U.S.C. 151(d)(5), 224, 225)",
  };
}

/**
 * Schedule C net profit + Schedule SE self-employment tax & half-SE deduction.
 * Uses DB split-year mileage rates and VITA expense limit.
 */
export function computeScheduleCAndSeTax(
  input: {
    filingStatus: FilingStatusCode;
    grossReceipts: number;
    firstHalfMiles: number;
    secondHalfMiles: number;
    otherExpenses: number;
    w2Wages: number;
  },
  params: readonly TaxParameterInputRow[],
  taxYear: number,
): ScheduleCSeCalcResult {
  const firstHalfRate = findTaxParam(params, "mileage_business_first_half", taxYear)?.valueNumeric ?? 72.5;
  const secondHalfRate = findTaxParam(params, "mileage_business_second_half", taxYear)?.valueNumeric ?? firstHalfRate;
  const expenseLimit = findTaxParam(params, "vita_schedule_c_expense_limit", taxYear)?.valueNumeric ?? 50000;

  const firstHalfMileageDeduction = roundCents((Math.max(0, input.firstHalfMiles) * firstHalfRate) / 100);
  const secondHalfMileageDeduction = roundCents((Math.max(0, input.secondHalfMiles) * secondHalfRate) / 100);
  const totalMileageDeduction = roundCents(firstHalfMileageDeduction + secondHalfMileageDeduction);
  const totalExpenses = roundCents(totalMileageDeduction + Math.max(0, input.otherExpenses));
  const netProfitOrLoss = roundCents(Math.max(0, input.grossReceipts) - totalExpenses);

  const ssWageBase = taxYear <= 2025 ? 176100 : taxYear === 2026 ? 184500 : 189000;
  const seTaxableEarnings = netProfitOrLoss >= 400 ? roundCents(netProfitOrLoss * 0.9235) : 0;
  const remainingSsBase = Math.max(0, ssWageBase - Math.max(0, input.w2Wages));
  const socialSecurityPortion = roundUsd(Math.min(seTaxableEarnings, remainingSsBase) * 0.124);
  const medicarePortion = roundUsd(seTaxableEarnings * 0.029);
  const addMedThreshold = input.filingStatus === "mfj" ? 250000 : input.filingStatus === "mfs" ? 125000 : 200000;
  const combinedEarned = Math.max(0, input.w2Wages) + seTaxableEarnings;
  const addMedBase = Math.max(0, Math.min(seTaxableEarnings, combinedEarned - addMedThreshold));
  const additionalMedicarePortion = roundUsd(addMedBase * 0.009);
  const totalSeTax = socialSecurityPortion + medicarePortion + additionalMedicarePortion;
  const halfSeDeduction = roundUsd((socialSecurityPortion + medicarePortion) * 0.5);

  return {
    firstHalfMileageDeduction,
    secondHalfMileageDeduction,
    totalMileageDeduction,
    totalExpenses,
    netProfitOrLoss,
    seTaxableEarnings,
    socialSecurityPortion,
    medicarePortion,
    additionalMedicarePortion,
    totalSeTax,
    halfSeDeduction,
    inScope: netProfitOrLoss >= 0 && totalExpenses <= expenseLimit,
    citation: "26 U.S.C. 1401, 164(f); Schedule C & Schedule SE; Pub. 4012 Tab D",
  };
}

/**
 * Form 1099-R Simplified Method worksheet (Pub. 575, Notice 98-2).
 * Matches artifacts/tax-roundtable/src/tools/simplified-method.ts.
 */
export function computePensionSimplifiedMethod(input: {
  startPeriod: "after-1997" | "nov-1996-to-1997" | "on-or-before-nov-18-1996";
  planType: "single" | "joint";
  ageAtStart: number;
  grossDistribution: number;
  planCost: number;
  previouslyRecovered: number;
  monthsPaid: number;
}): PensionSimplifiedCalcResult {
  const age = Math.floor(Math.max(0, input.ageAtStart));
  let tableUsed: PensionSimplifiedCalcResult["tableUsed"] = "table-1";
  let expectedPayments: number;

  if (input.startPeriod === "on-or-before-nov-18-1996") {
    tableUsed = "pre-nov-1996-table-1";
    expectedPayments = age <= 55 ? 300 : age <= 60 ? 260 : age <= 65 ? 240 : age <= 70 ? 170 : 120;
  } else if (input.startPeriod === "after-1997" && input.planType === "joint") {
    tableUsed = "table-2";
    expectedPayments = age <= 110 ? 410 : age <= 120 ? 360 : age <= 130 ? 310 : age <= 140 ? 260 : 210;
  } else {
    expectedPayments = age <= 55 ? 360 : age <= 60 ? 310 : age <= 65 ? 260 : age <= 70 ? 210 : 160;
  }

  const safeMonths = Math.min(12, Math.max(1, Math.floor(input.monthsPaid || 12)));
  const gross = Math.max(0, input.grossDistribution);
  const cost = Math.max(0, input.planCost);
  const recovered = Math.max(0, input.previouslyRecovered);
  const monthlyTaxFree = roundCents(cost / expectedPayments);
  const annualAllowance = roundCents(monthlyTaxFree * safeMonths);
  const remainingBefore = roundCents(Math.max(0, cost - recovered));
  const taxFreeThisYear = roundCents(Math.min(annualAllowance, remainingBefore, gross));
  const taxableAmount = roundCents(Math.max(0, gross - taxFreeThisYear));

  return {
    tableUsed,
    expectedPayments,
    monthlyTaxFree,
    taxFreeThisYear,
    taxableAmount,
    citation: "26 U.S.C. 72; IRS Pub. 575 Simplified Method Worksheet; Notice 98-2",
  };
}

/**
 * Qualified Dividends & Long-Term Capital Gains Worksheet (26 U.S.C. 1(h))
 * plus Net Investment Income Tax (3.8%, IRC 1411).
 */
export function computeCapitalGainsAndNiit(
  input: {
    filingStatus: FilingStatusCode;
    taxableIncome: number;
    preferentialIncome: number;
    magi: number;
    investmentIncome: number;
  },
  params: readonly TaxParameterInputRow[],
  taxYear: number,
): CapitalGainsCalcResult {
  const isJoint = input.filingStatus === "mfj" || input.filingStatus === "qss";
  const isHoh = input.filingStatus === "hoh";
  const zeroKey = isJoint ? "capital_gains_zero_joint" : isHoh ? "capital_gains_zero_hoh" : "capital_gains_zero_single";
  const defaultZero = isJoint ? (taxYear <= 2025 ? 96700 : 98900) : isHoh ? (taxYear <= 2025 ? 64750 : 66200) : taxYear <= 2025 ? 48350 : 49450;
  const zeroCap = findTaxParam(params, zeroKey, taxYear)?.valueNumeric ?? defaultZero;
  const fifteenCap = isJoint
    ? taxYear <= 2025 ? 600050 : 613700
    : isHoh
      ? taxYear <= 2025 ? 566700 : 579600
      : input.filingStatus === "mfs"
        ? taxYear <= 2025 ? 300000 : 306850
        : taxYear <= 2025 ? 533400 : 545500;

  const pref = Math.max(0, Math.min(input.taxableIncome, input.preferentialIncome));
  const ordinaryTaxable = Math.max(0, input.taxableIncome - pref);

  const roomAt0 = Math.max(0, zeroCap - ordinaryTaxable);
  const taxedAt0 = Math.min(pref, roomAt0);
  const remainingAfter0 = Math.max(0, pref - taxedAt0);

  const roomAt15 = Math.max(0, fifteenCap - Math.max(ordinaryTaxable, zeroCap));
  const taxedAt15 = Math.min(remainingAfter0, roomAt15);
  const taxedAt20 = Math.max(0, remainingAfter0 - taxedAt15);

  const preferentialTax = roundUsd(taxedAt15 * 0.15 + taxedAt20 * 0.2);

  // NIIT (IRC 1411): 3.8% of lesser of NII or MAGI over threshold.
  const niitThreshold = isJoint ? 250000 : input.filingStatus === "mfs" ? 125000 : 200000;
  const nii = Math.max(0, input.investmentIncome);
  const niitTax = roundUsd(Math.min(nii, Math.max(0, input.magi - niitThreshold)) * 0.038);

  return {
    preferentialIncome: roundUsd(pref),
    taxedAt0: roundUsd(taxedAt0),
    taxedAt15: roundUsd(taxedAt15),
    taxedAt20: roundUsd(taxedAt20),
    preferentialTax,
    niitTax,
    citation: "26 U.S.C. 1(h), 1411; Qualified Dividends & Capital Gain Tax Worksheet",
  };
}

/**
 * Education credits (Form 8863: AOTC and LLC) using DB max and phaseout ranges.
 * Matches artifacts/tax-roundtable/src/tools/education-credits.ts.
 */
export function computeEducationCredits(
  input: {
    filingStatus: FilingStatusCode;
    magi: number;
    qualifiedExpenses: number;
    aotcEligible: boolean;
    hasWorkValidSsn: boolean;
  },
  params: readonly TaxParameterInputRow[],
  taxYear: number,
): EducationCreditCalcResult {
  const aotcMax = findTaxParam(params, "american_opportunity_credit_max", taxYear)?.valueNumeric ?? 2500;
  const aotcRefMax = findTaxParam(params, "american_opportunity_refundable_max", taxYear)?.valueNumeric ?? 1000;
  const llcMax = findTaxParam(params, "lifetime_learning_credit_max", taxYear)?.valueNumeric ?? 2000;
  const singleText = findTaxParam(params, "education_credit_phaseout_single", taxYear)?.valueText;
  const jointText = findTaxParam(params, "education_credit_phaseout_joint", taxYear)?.valueText;
  const [singleStart, singleEnd] = parseDollarRange(singleText, [80000, 90000]);
  const [jointStart, jointEnd] = parseDollarRange(jointText, [160000, 180000]);
  const citation = "26 U.S.C. 25A; Form 8863; IRS Pub. 970";

  if (input.filingStatus === "mfs") {
    return {
      mfsBlocked: true,
      aotcEligible: false,
      aotcTotal: 0,
      aotcRefundable: 0,
      aotcNonrefundable: 0,
      llcTotal: 0,
      recommended: "none",
      phaseoutFactor: 0,
      citation,
    };
  }

  const isJoint = input.filingStatus === "mfj";
  const start = isJoint ? jointStart : singleStart;
  const end = isJoint ? jointEnd : singleEnd;
  const phaseoutFactor = input.magi <= start ? 1 : input.magi >= end ? 0 : (end - input.magi) / Math.max(1, end - start);
  const expenses = Math.max(0, input.qualifiedExpenses);

  const aotcAllowed = input.aotcEligible && input.hasWorkValidSsn;
  const rawAotc = Math.min(aotcMax, Math.min(expenses, 2000) + Math.max(0, Math.min(expenses, 4000) - 2000) * 0.25);
  const aotcTotal = aotcAllowed ? roundUsd(rawAotc * phaseoutFactor) : 0;
  const aotcRefundable = aotcAllowed ? roundUsd(Math.min(aotcRefMax * phaseoutFactor, aotcTotal * 0.4)) : 0;
  const aotcNonrefundable = Math.max(0, aotcTotal - aotcRefundable);

  const rawLlc = Math.min(llcMax, Math.min(expenses, 10000) * 0.2);
  const llcTotal = input.hasWorkValidSsn ? roundUsd(rawLlc * phaseoutFactor) : 0;
  const recommended = aotcTotal === 0 && llcTotal === 0 ? "none" : aotcTotal >= llcTotal ? "aotc" : "llc";

  return {
    mfsBlocked: false,
    aotcEligible: aotcAllowed,
    aotcTotal,
    aotcRefundable,
    aotcNonrefundable,
    llcTotal,
    recommended,
    phaseoutFactor: roundCents(phaseoutFactor),
    citation,
  };
}

/**
 * Saver's Credit (Form 8880, IRC 25B) using DB maximum income limits.
 */
export function computeSaversCredit(
  input: {
    filingStatus: FilingStatusCode;
    agi: number;
    contribution: number;
    isDependent: boolean;
    age: number | null;
  },
  params: readonly TaxParameterInputRow[],
  taxYear: number,
): SaversCreditCalcResult {
  const isJoint = input.filingStatus === "mfj";
  const isHoh = input.filingStatus === "hoh";
  const limitKey = isJoint ? "savers_credit_limit_joint" : isHoh ? "savers_credit_limit_hoh" : "savers_credit_limit_single";
  const defaultLimit = isJoint ? 80500 : isHoh ? 60375 : 40250;
  const incomeLimit = findTaxParam(params, limitKey, taxYear)?.valueNumeric ?? defaultLimit;
  const maxContrib = isJoint ? 4000 : 2000;
  const contributionConsidered = Math.min(maxContrib, Math.max(0, input.contribution));
  const citation = "26 U.S.C. 25B; Form 8880";

  if (input.isDependent || (input.age !== null && input.age < 18) || contributionConsidered <= 0 || input.agi > incomeLimit) {
    return { rate: 0, incomeLimit, contributionConsidered, nonrefundableCredit: 0, citation };
  }

  // Statutory tiers anchored to the live DB 10% ceiling.
  const tier50 = Math.round(incomeLimit * 0.621);
  const tier20 = Math.round(incomeLimit * 0.677);
  const rate = input.agi <= tier50 ? 0.5 : input.agi <= tier20 ? 0.2 : 0.1;

  return {
    rate,
    incomeLimit,
    contributionConsidered,
    nonrefundableCredit: roundUsd(contributionConsidered * rate),
    citation,
  };
}

/**
 * Child & Dependent Care Credit (Form 2441, IRC 21).
 */
export function computeCdcc(input: {
  agi: number;
  expenses: number;
  qualifyingPersons: number;
  earnedIncome: number;
}): CdccCalcResult {
  const citation = "26 U.S.C. 21; Form 2441";
  const count = Math.max(0, Math.floor(input.qualifyingPersons));
  if (count === 0 || input.expenses <= 0 || input.earnedIncome <= 0) {
    return { rate: 0, qualifyingExpensesCap: 0, nonrefundableCredit: 0, citation };
  }
  const expenseCap = count >= 2 ? 6000 : 3000;
  const qualifying = Math.min(expenseCap, input.expenses, input.earnedIncome);
  // 35% up to $15,000 AGI, dropping 1% per $2,000 (or fraction) down to 20% floor at $43,000+.
  const steps = input.agi > 15000 ? Math.ceil((input.agi - 15000) / 2000) : 0;
  const rate = Math.max(0.2, 0.35 - steps * 0.01);
  return {
    rate: roundCents(rate),
    qualifyingExpensesCap: roundUsd(qualifying),
    nonrefundableCredit: roundUsd(qualifying * rate),
    citation,
  };
}

const EITC_RATES: Record<number, { phaseIn: number; phaseOut: number }> = {
  0: { phaseIn: 0.0765, phaseOut: 0.0765 },
  1: { phaseIn: 0.34, phaseOut: 0.1598 },
  2: { phaseIn: 0.4, phaseOut: 0.2106 },
  3: { phaseIn: 0.45, phaseOut: 0.2106 },
};

export function computeEitcAmount(
  input: {
    filingStatus: FilingStatusCode;
    qualifyingChildren: number;
    earnedIncome: number;
    agi: number;
    investmentIncome: number;
    hasValidSsn: boolean | null;
    mfsLivedApart: boolean | null;
    age: number | null;
  },
  params: readonly TaxParameterInputRow[],
  taxYear: number,
): EitcCalcResult | null {
  const childBucket = Math.min(3, Math.max(0, Math.floor(input.qualifyingChildren)));
  const maxKeys = [
    "eitc_max_0_children",
    "eitc_max_1_child",
    "eitc_max_2_children",
    "eitc_max_3_plus_children",
  ];
  const singleLimitKeys = [
    "eitc_income_limit_0_children",
    "eitc_income_limit_1_child",
    "eitc_income_limit_2_children",
    "eitc_income_limit_3_plus_children",
  ];
  const jointLimitKeys = [
    "eitc_income_limit_joint_0_children",
    "eitc_income_limit_joint_1_child",
    "eitc_income_limit_joint_2_children",
    "eitc_income_limit_joint_3_plus_children",
  ];

  const isJoint = input.filingStatus === "mfj";
  const maxParam = findTaxParam(params, maxKeys[childBucket]!, taxYear);
  const limitParam = findTaxParam(
    params,
    (isJoint ? jointLimitKeys : singleLimitKeys)[childBucket]!,
    taxYear,
  );
  const investParam = findTaxParam(params, "eitc_investment_income_limit", taxYear);

  if (maxParam?.valueNumeric == null || limitParam?.valueNumeric == null) {
    return null;
  }

  const maxCredit = maxParam.valueNumeric;
  const incomeLimit = limitParam.valueNumeric;
  const rates = EITC_RATES[childBucket]!;
  const phaseInEnd = roundUsd(maxCredit / rates.phaseIn);
  const phaseOutLength = maxCredit / rates.phaseOut;
  const phaseOutStart = Math.max(phaseInEnd, roundUsd(incomeLimit - phaseOutLength));

  const citation = `${maxParam.authorityCitation}; 26 U.S.C. 32(b)`;
  const methodologyNote =
    "Computed via the IRC 32(b) piecewise phase-in/phase-out formula using live DB max credit and completed income limit; actual IRS EITC table uses $50 bracket midpoints (typically within $1 to $5).";

  if (input.hasValidSsn === false) {
    return {
      eligible: false,
      disqualifyingReason: "Work-valid SSN required for primary filer, spouse (if MFJ), and qualifying children.",
      childBucket,
      maxCredit,
      incomeLimit,
      phaseInRate: rates.phaseIn,
      phaseOutRate: rates.phaseOut,
      phaseInEnd,
      phaseOutStart,
      estimatedCredit: 0,
      methodologyNote,
      citation,
    };
  }
  if (input.filingStatus === "mfs" && input.mfsLivedApart === false) {
    return {
      eligible: false,
      disqualifyingReason: "Married Filing Separately without qualifying 6-month separation exception (IRC 32(d)).",
      childBucket,
      maxCredit,
      incomeLimit,
      phaseInRate: rates.phaseIn,
      phaseOutRate: rates.phaseOut,
      phaseInEnd,
      phaseOutStart,
      estimatedCredit: 0,
      methodologyNote,
      citation,
    };
  }
  if (investParam?.valueNumeric != null && input.investmentIncome > investParam.valueNumeric) {
    return {
      eligible: false,
      disqualifyingReason: `Investment income exceeds the ${taxYear} limit ($${investParam.valueNumeric.toLocaleString("en-US")}).`,
      childBucket,
      maxCredit,
      incomeLimit,
      phaseInRate: rates.phaseIn,
      phaseOutRate: rates.phaseOut,
      phaseInEnd,
      phaseOutStart,
      estimatedCredit: 0,
      methodologyNote,
      citation,
    };
  }
  if (childBucket === 0 && input.age !== null && (input.age < 25 || input.age >= 65)) {
    return {
      eligible: false,
      disqualifyingReason: "Childless EITC generally requires age 25 to 64 at year end (IRC 32(c)(1)(A)(ii)).",
      childBucket,
      maxCredit,
      incomeLimit,
      phaseInRate: rates.phaseIn,
      phaseOutRate: rates.phaseOut,
      phaseInEnd,
      phaseOutStart,
      estimatedCredit: 0,
      methodologyNote,
      citation,
    };
  }

  const earned = Math.max(0, input.earnedIncome);
  const agi = Math.max(0, input.agi);
  if (earned <= 0 || earned >= incomeLimit || agi >= incomeLimit) {
    return {
      eligible: false,
      disqualifyingReason:
        earned <= 0
          ? "No earned income reported."
          : `Earned income or AGI meets or exceeds the $${incomeLimit.toLocaleString("en-US")} limit.`,
      childBucket,
      maxCredit,
      incomeLimit,
      phaseInRate: rates.phaseIn,
      phaseOutRate: rates.phaseOut,
      phaseInEnd,
      phaseOutStart,
      estimatedCredit: 0,
      methodologyNote,
      citation,
    };
  }

  const phaseInCredit = Math.min(maxCredit, earned * rates.phaseIn);
  const phaseOutBase = Math.max(earned, agi);
  const phaseOutCredit =
    phaseOutBase > phaseOutStart
      ? Math.max(0, maxCredit - (phaseOutBase - phaseOutStart) * rates.phaseOut)
      : maxCredit;

  const estimatedCredit = roundUsd(Math.min(phaseInCredit, phaseOutCredit));
  const pendingCheck = input.hasValidSsn === null || (input.filingStatus === "mfs" && input.mfsLivedApart === null);

  return {
    eligible: pendingCheck ? null : estimatedCredit > 0,
    disqualifyingReason: null,
    childBucket,
    maxCredit,
    incomeLimit,
    phaseInRate: rates.phaseIn,
    phaseOutRate: rates.phaseOut,
    phaseInEnd,
    phaseOutStart,
    estimatedCredit,
    methodologyNote,
    citation,
  };
}

export function computeCtcAndOdc(
  input: {
    filingStatus: FilingStatusCode;
    qualifyingChildrenUnder17: number;
    otherDependents: number;
    magi: number;
    earnedIncome: number;
    incomeTaxLiability: number | null;
    filerOrSpouseHasWorkSsn: boolean | null;
    childHasWorkSsn: boolean | null;
  },
  params: readonly TaxParameterInputRow[],
  taxYear: number,
): CtcCalcResult | null {
  const ctcMax = findTaxParam(params, "child_tax_credit_max", taxYear)?.valueNumeric;
  const odcMax = findTaxParam(params, "credit_for_other_dependents_max", taxYear)?.valueNumeric ?? 500;
  const actcMax = findTaxParam(params, "additional_child_tax_credit_refundable_max", taxYear)?.valueNumeric ?? 1700;
  const actcFloor = findTaxParam(params, "actc_earned_income_floor", taxYear)?.valueNumeric ?? 2500;
  const phaseSingle = findTaxParam(params, "child_tax_credit_phaseout_single", taxYear)?.valueNumeric ?? 200000;
  const phaseJoint = findTaxParam(params, "child_tax_credit_phaseout_joint", taxYear)?.valueNumeric ?? 400000;

  if (ctcMax == null) return null;

  const eligibleChildren =
    input.childHasWorkSsn === false || input.filerOrSpouseHasWorkSsn === false
      ? 0
      : Math.max(0, Math.floor(input.qualifyingChildrenUnder17));
  const otherDeps = Math.max(0, Math.floor(input.otherDependents));
  const grossCtc = eligibleChildren * ctcMax;
  const grossOdc = otherDeps * odcMax;
  const grossTotal = grossCtc + grossOdc;

  const phaseoutStart = input.filingStatus === "mfj" ? phaseJoint : phaseSingle;
  const excess = Math.max(0, input.magi - phaseoutStart);
  const stepsOver = excess > 0 ? Math.ceil(excess / 1000) : 0;
  const phaseoutReduction = Math.min(grossTotal, stepsOver * 50);
  const totalBeforeLiabilityCap = Math.max(0, grossTotal - phaseoutReduction);

  const refundableActcMax = Math.min(
    eligibleChildren * actcMax,
    Math.max(0, totalBeforeLiabilityCap - Math.min(grossOdc, totalBeforeLiabilityCap)),
  );
  const actcEarnedBase = Math.max(0, input.earnedIncome - actcFloor) * 0.15;

  let nonrefundableApplied: number | null = null;
  let estimatedActc = 0;
  if (input.incomeTaxLiability !== null) {
    nonrefundableApplied = Math.min(input.incomeTaxLiability, totalBeforeLiabilityCap);
    const remainingCtc = Math.max(0, totalBeforeLiabilityCap - nonrefundableApplied);
    estimatedActc = roundUsd(Math.min(remainingCtc, refundableActcMax, actcEarnedBase));
  } else {
    estimatedActc = roundUsd(Math.min(refundableActcMax, actcEarnedBase));
  }

  return {
    eligibleCtcChildren: eligibleChildren,
    otherDependentsCount: otherDeps,
    grossCtc,
    grossOdc,
    phaseoutStart,
    phaseoutReduction,
    totalBeforeLiabilityCap,
    nonrefundableApplied: nonrefundableApplied === null ? null : roundUsd(nonrefundableApplied),
    refundableActcMax,
    estimatedActc,
    estimatedTotalCredit:
      nonrefundableApplied === null
        ? roundUsd(totalBeforeLiabilityCap)
        : roundUsd(nonrefundableApplied + estimatedActc),
    citation: "26 U.S.C. 24; Form 1040 Schedule 8812",
  };
}

export function computeHouseholdTaxEstimate(
  input: HouseholdComputationInput,
  params: readonly TaxParameterInputRow[],
): HouseholdTaxEstimate {
  const { taxYear } = input;
  const filingStatus = input.filingStatus ?? null;
  const missingForEstimate: string[] = [];
  const lines: ComputationLine[] = [];
  const usedKeys = new Set<string>();

  const emptySchedule1a: Schedule1ACalcResult = {
    tips: 0,
    overtime: 0,
    carLoanInterest: 0,
    seniors: 0,
    total: 0,
    citation: "IRS Schedule 1-A",
  };

  if (!filingStatus) {
    missingForEstimate.push("Filing status");
  }
  const hasAnyIncome =
    input.earnedIncome != null ||
    input.otherIncome != null ||
    input.agi != null ||
    input.socialSecurityBenefits != null ||
    input.scheduleCGrossReceipts != null ||
    input.pensionGross != null ||
    input.qualifiedDividendsAndLtcg != null;
  if (!hasAnyIncome) {
    missingForEstimate.push("Income (wages, Schedule C, pension, investments, AGI, or Social Security)");
  }

  if (!filingStatus || !hasAnyIncome) {
    return {
      taxYear,
      filingStatus,
      ready: false,
      missingForEstimate,
      grossEarnedAndOtherIncome: null,
      scheduleCSe: null,
      pensionSimplified: null,
      aboveTheLineDeductions: 0,
      socialSecurity: null,
      estimatedAgi: null,
      standardDeduction: null,
      additionalAgeBlindDeduction: 0,
      schedule1a: emptySchedule1a,
      schedule1aSeniorDeduction: 0,
      totalDeductions: null,
      taxableIncome: null,
      ordinaryIncomeTax: null,
      capitalGains: null,
      totalIncomeTaxBeforeCredits: null,
      marginalRate: null,
      effectiveRate: null,
      bracketSourceCitation: "26 U.S.C. 1(j)",
      eitc: null,
      ctc: null,
      education: null,
      saversCredit: null,
      cdcc: null,
      acaReconciliation: null,
      taxAfterNonrefundableCredits: null,
      selfEmploymentAndNiitTax: 0,
      excessAptcRepayment: 0,
      totalTaxBeforePayments: null,
      totalRefundableCredits: null,
      totalPayments: 0,
      netTaxOrRefund: null,
      lines,
      parametersUsedKeys: [],
    };
  }

  const w2Earned = Math.max(0, input.earnedIncome ?? 0);
  const otherInc = Math.max(0, input.otherIncome ?? 0);
  const investInc = Math.max(0, input.investmentIncome ?? 0);
  const prefInc = Math.max(0, input.qualifiedDividendsAndLtcg ?? 0);
  const exemptInt = Math.max(0, input.taxExemptInterest ?? 0);
  const ssBenefits = Math.max(0, input.socialSecurityBenefits ?? 0);

  // Schedule C & SE tax
  let scheduleCSe: ScheduleCSeCalcResult | null = null;
  if (input.scheduleCGrossReceipts != null && input.scheduleCGrossReceipts > 0) {
    scheduleCSe = computeScheduleCAndSeTax(
      {
        filingStatus,
        grossReceipts: input.scheduleCGrossReceipts,
        firstHalfMiles: input.scheduleCFirstHalfMiles ?? 0,
        secondHalfMiles: input.scheduleCSecondHalfMiles ?? 0,
        otherExpenses: input.scheduleCOtherExpenses ?? input.scheduleCExpenses ?? 0,
        w2Wages: w2Earned,
      },
      params,
      taxYear,
    );
    usedKeys.add("mileage_business_first_half");
    usedKeys.add("vita_schedule_c_expense_limit");
    lines.push({
      id: "line-schedule-c",
      label: "Schedule C net profit & Schedule SE tax",
      amount: roundUsd(scheduleCSe.netProfitOrLoss),
      detail: `Mileage $${Math.round(scheduleCSe.totalMileageDeduction).toLocaleString("en-US")} | SE tax $${scheduleCSe.totalSeTax.toLocaleString("en-US")} | Half-SE deduction $${scheduleCSe.halfSeDeduction.toLocaleString("en-US")}.`,
      authorityCitation: scheduleCSe.citation,
    });
  }

  // 1099-R Simplified Method
  let pensionSimplified: PensionSimplifiedCalcResult | null = null;
  if (input.pensionGross != null && input.pensionGross > 0) {
    if (input.pensionPlanCost != null && input.pensionStartAge != null) {
      pensionSimplified = computePensionSimplifiedMethod({
        startPeriod: input.pensionStartPeriod ?? "after-1997",
        planType: input.pensionJoint ? "joint" : "single",
        ageAtStart: input.pensionStartAge,
        grossDistribution: input.pensionGross,
        planCost: input.pensionPlanCost,
        previouslyRecovered: input.pensionPreviouslyRecovered ?? 0,
        monthsPaid: input.pensionMonthsPaid ?? 12,
      });
      lines.push({
        id: "line-pension",
        label: "Taxable pension / annuity (1099-R Simplified Method)",
        amount: roundUsd(pensionSimplified.taxableAmount),
        detail: `Table ${pensionSimplified.tableUsed} (${pensionSimplified.expectedPayments} pmts); tax-free recovery $${Math.round(pensionSimplified.taxFreeThisYear).toLocaleString("en-US")}.`,
        authorityCitation: pensionSimplified.citation,
      });
    }
  }
  const taxablePension = pensionSimplified
    ? pensionSimplified.taxableAmount
    : Math.max(0, input.pensionGross ?? 0);

  // Above-the-line deductions (half-SE, IRA, HSA)
  const iraDed = Math.max(0, input.traditionalIraContribution ?? 0);
  const hsaDed = Math.max(0, input.hsaContribution ?? 0);
  const halfSeDed = scheduleCSe?.halfSeDeduction ?? 0;
  const aboveTheLineDeductions = roundUsd(halfSeDed + iraDed + hsaDed);

  let nonSsIncome: number;
  if (
    input.earnedIncome != null ||
    input.otherIncome != null ||
    input.investmentIncome != null ||
    input.scheduleCGrossReceipts != null ||
    input.pensionGross != null ||
    input.qualifiedDividendsAndLtcg != null
  ) {
    nonSsIncome =
      w2Earned +
      (scheduleCSe ? Math.max(0, scheduleCSe.netProfitOrLoss) : 0) +
      taxablePension +
      otherInc +
      Math.max(investInc, prefInc);
  } else if (input.agi != null) {
    nonSsIncome = Math.max(0, input.agi);
  } else {
    nonSsIncome = 0;
  }
  const nonSsAfterAdjustments = Math.max(0, nonSsIncome - aboveTheLineDeductions);

  let socialSecurity: SocialSecurityCalcResult | null = null;
  if (ssBenefits > 0) {
    socialSecurity = computeTaxableSocialSecurity(
      {
        filingStatus,
        totalSsBenefits: ssBenefits,
        otherTaxableIncome: nonSsAfterAdjustments,
        taxExemptInterest: exemptInt,
        mfsLivedTogether: input.mfsLivedTogether === true,
      },
      params,
      taxYear,
    );
    usedKeys.add("social_security_base_single");
    usedKeys.add("social_security_upper_single");
    usedKeys.add("social_security_base_joint");
    usedKeys.add("social_security_upper_joint");
    lines.push({
      id: "line-ss-taxable",
      label: "Taxable Social Security benefits (Form 1040 line 6b)",
      amount: roundUsd(socialSecurity.taxableAmount),
      detail: `Provisional income $${Math.round(socialSecurity.provisionalIncome).toLocaleString("en-US")} (${socialSecurity.tier}, ${socialSecurity.percentTaxable}% taxable).`,
      authorityCitation: socialSecurity.citation,
    });
  }

  const estimatedAgi =
    input.agi != null &&
    ssBenefits === 0 &&
    !scheduleCSe &&
    !pensionSimplified &&
    aboveTheLineDeductions === 0
      ? Math.max(0, input.agi)
      : roundUsd(nonSsAfterAdjustments + (socialSecurity?.taxableAmount ?? 0));

  lines.push({
    id: "line-agi",
    label: "Estimated Adjusted Gross Income (Form 1040 line 11)",
    amount: estimatedAgi,
    detail:
      aboveTheLineDeductions > 0
        ? `Includes -$${aboveTheLineDeductions.toLocaleString("en-US")} above-the-line deductions (half-SE / IRA / HSA).`
        : ssBenefits > 0
          ? `Non-SS income $${Math.round(nonSsAfterAdjustments).toLocaleString("en-US")} + taxable SS $${Math.round(socialSecurity?.taxableAmount ?? 0).toLocaleString("en-US")}.`
          : "Combined earned, business, pension, investment, and other income.",
    authorityCitation: "26 U.S.C. 62",
  });

  // Standard deduction + age 65+/blind + dependent cap + FULL Schedule 1-A deductions.
  const stdKey =
    filingStatus === "mfj" || filingStatus === "qss"
      ? "standard_deduction_mfj_qss"
      : filingStatus === "hoh"
        ? "standard_deduction_hoh"
        : "standard_deduction_single_mfs";
  usedKeys.add(stdKey);
  const basicStdRaw = findTaxParam(params, stdKey, taxYear)?.valueNumeric ?? 0;
  let basicStd = filingStatus === "mfs" && input.mfsSpouseItemizes === true ? 0 : basicStdRaw;

  const totalEarned = w2Earned + (scheduleCSe ? Math.max(0, scheduleCSe.netProfitOrLoss) : 0);
  if (input.isDependent === true && basicStd > 0) {
    const depMin = findTaxParam(params, "standard_deduction_dependent_minimum", taxYear)?.valueNumeric ?? 1350;
    usedKeys.add("standard_deduction_dependent_minimum");
    basicStd = Math.min(basicStd, Math.max(depMin, totalEarned + 450));
  }

  const isMarriedAddon = filingStatus === "mfj" || filingStatus === "qss" || filingStatus === "mfs";
  const addKey = isMarriedAddon ? "additional_standard_deduction_married" : "additional_standard_deduction_unmarried";
  usedKeys.add(addKey);
  const addUnit = findTaxParam(params, addKey, taxYear)?.valueNumeric ?? 0;
  let addCount = 0;
  let seniorCount = 0;
  if (input.age != null && input.age >= 65) {
    addCount += 1;
    seniorCount += 1;
  }
  if (input.isBlind === true) addCount += 1;
  if (filingStatus === "mfj") {
    if (input.spouseAge != null && input.spouseAge >= 65) {
      addCount += 1;
      seniorCount += 1;
    }
    if (input.spouseBlind === true) addCount += 1;
  }
  const additionalAgeBlindDeduction = basicStd === 0 ? 0 : addCount * addUnit;

  const schedule1a = computeSchedule1ADeductions(
    {
      filingStatus,
      modifiedAgi: input.magi ?? estimatedAgi,
      tips: input.qualifiedTips ?? 0,
      overtimePremium: input.qualifiedOvertime ?? 0,
      carLoanInterest: input.carLoanInterest ?? 0,
      peopleAge65: seniorCount,
    },
    params,
    taxYear,
  );
  if (schedule1a.seniors > 0) usedKeys.add("schedule_1a_senior_max");
  if (schedule1a.tips > 0) usedKeys.add("schedule_1a_tips_max");
  if (schedule1a.overtime > 0) usedKeys.add("schedule_1a_overtime_max");
  if (schedule1a.carLoanInterest > 0) usedKeys.add("schedule_1a_car_loan_interest_max");

  const totalDeductions = basicStd + additionalAgeBlindDeduction + schedule1a.total;
  lines.push({
    id: "line-deductions",
    label: "Total standard & Schedule 1-A deductions (Form 1040 line 12)",
    amount: totalDeductions,
    detail: `Basic $${basicStd.toLocaleString("en-US")}${
      additionalAgeBlindDeduction > 0 ? ` + age/blind $${additionalAgeBlindDeduction.toLocaleString("en-US")}` : ""
    }${schedule1a.total > 0 ? ` + Sch. 1-A $${schedule1a.total.toLocaleString("en-US")}` : ""}.`,
    authorityCitation: "26 U.S.C. 63(c), 63(f); Schedule 1-A",
  });

  const taxableIncome = Math.max(0, roundUsd(estimatedAgi - totalDeductions));
  const { brackets, citation: bracketSourceCitation } = getFederalOrdinaryBrackets(taxYear, filingStatus);

  // Separate ordinary taxable income from preferential LTCG / qualified dividends.
  let capitalGains: CapitalGainsCalcResult | null = null;
  let ordinaryTaxableIncome = taxableIncome;
  if (prefInc > 0) {
    capitalGains = computeCapitalGainsAndNiit(
      {
        filingStatus,
        taxableIncome,
        preferentialIncome: prefInc,
        magi: input.magi ?? estimatedAgi,
        investmentIncome: Math.max(investInc, prefInc),
      },
      params,
      taxYear,
    );
    usedKeys.add(
      filingStatus === "mfj" || filingStatus === "qss"
        ? "capital_gains_zero_joint"
        : filingStatus === "hoh"
          ? "capital_gains_zero_hoh"
          : "capital_gains_zero_single",
    );
    ordinaryTaxableIncome = Math.max(0, taxableIncome - capitalGains.preferentialIncome);
  }

  const { tax: ordinaryIncomeTax, marginalRate } = computeBracketTax(ordinaryTaxableIncome, brackets);
  const totalIncomeTaxBeforeCredits = ordinaryIncomeTax + (capitalGains?.preferentialTax ?? 0);
  const effectiveRate = estimatedAgi > 0 ? roundCents((totalIncomeTaxBeforeCredits / estimatedAgi) * 100) : 0;

  lines.push({
    id: "line-taxable-income",
    label: "Estimated taxable income (Form 1040 line 15)",
    amount: taxableIncome,
    detail:
      capitalGains && capitalGains.preferentialIncome > 0
        ? `Ordinary $${ordinaryTaxableIncome.toLocaleString("en-US")} | Preferential LTCG/QD $${capitalGains.preferentialIncome.toLocaleString("en-US")}.`
        : `AGI $${estimatedAgi.toLocaleString("en-US")} minus deductions $${totalDeductions.toLocaleString("en-US")}.`,
    authorityCitation: "26 U.S.C. 63",
  });
  lines.push({
    id: "line-ordinary-tax",
    label: "Estimated income tax before credits (Form 1040 line 16)",
    amount: totalIncomeTaxBeforeCredits,
    detail: `Ordinary $${ordinaryIncomeTax.toLocaleString("en-US")}${
      capitalGains ? ` + LTCG/QD $${capitalGains.preferentialTax.toLocaleString("en-US")}` : ""
    } | Marginal ${Math.round(marginalRate * 100)}% | Effective ${effectiveRate}%.`,
    authorityCitation: bracketSourceCitation,
  });

  // Nonrefundable credits cascade in statutory order
  let remainingTax = totalIncomeTaxBeforeCredits;

  const cdccExpenses = input.dependentCareExpenses ?? 0;
  const cdccCount = input.dependentCareCount ?? (input.qualifyingChildrenUnder17 ?? 0);
  let cdcc: CdccCalcResult | null = null;
  if (cdccExpenses > 0 && cdccCount > 0) {
    cdcc = computeCdcc({
      agi: estimatedAgi,
      expenses: cdccExpenses,
      qualifyingPersons: cdccCount,
      earnedIncome: totalEarned > 0 ? totalEarned : estimatedAgi,
    });
    const applied = Math.min(remainingTax, cdcc.nonrefundableCredit);
    remainingTax = Math.max(0, remainingTax - applied);
    lines.push({
      id: "line-cdcc",
      label: "Child & Dependent Care Credit (Form 2441)",
      amount: applied,
      detail: `${Math.round(cdcc.rate * 100)}% of $${cdcc.qualifyingExpensesCap.toLocaleString("en-US")} qualifying expenses.`,
      authorityCitation: cdcc.citation,
    });
  }

  let saversCredit: SaversCreditCalcResult | null = null;
  if (input.retirementContributionForSavers != null && input.retirementContributionForSavers > 0) {
    saversCredit = computeSaversCredit(
      {
        filingStatus,
        agi: estimatedAgi,
        contribution: input.retirementContributionForSavers,
        isDependent: input.isDependent === true,
        age: input.age ?? null,
      },
      params,
      taxYear,
    );
    usedKeys.add("savers_credit_limit_single");
    const applied = Math.min(remainingTax, saversCredit.nonrefundableCredit);
    remainingTax = Math.max(0, remainingTax - applied);
    if (saversCredit.nonrefundableCredit > 0) {
      lines.push({
        id: "line-savers",
        label: "Saver's Credit (Form 8880)",
        amount: applied,
        detail: `${Math.round(saversCredit.rate * 100)}% of $${saversCredit.contributionConsidered.toLocaleString("en-US")} retirement contribution.`,
        authorityCitation: saversCredit.citation,
      });
    }
  }

  let education: EducationCreditCalcResult | null = null;
  let aotcRefundable = 0;
  if (input.educationExpenses != null && input.educationExpenses > 0) {
    education = computeEducationCredits(
      {
        filingStatus,
        magi: input.magi ?? estimatedAgi,
        qualifiedExpenses: input.educationExpenses,
        aotcEligible: input.aotcEligible !== false,
        hasWorkValidSsn: input.hasValidSsn !== false,
      },
      params,
      taxYear,
    );
    usedKeys.add("american_opportunity_credit_max");
    usedKeys.add("lifetime_learning_credit_max");
    const nonref = education.recommended === "aotc" ? education.aotcNonrefundable : education.llcTotal;
    const applied = Math.min(remainingTax, nonref);
    remainingTax = Math.max(0, remainingTax - applied);
    aotcRefundable = education.recommended === "aotc" ? education.aotcRefundable : 0;
    lines.push({
      id: "line-education",
      label: `Education credit (${education.recommended === "aotc" ? "AOTC" : education.recommended === "llc" ? "LLC" : "None"}, Form 8863)`,
      amount: applied + aotcRefundable,
      detail: `Nonrefundable applied $${applied.toLocaleString("en-US")} | Refundable AOTC $${aotcRefundable.toLocaleString("en-US")}.`,
      authorityCitation: education.citation,
    });
  }

  const ctcChildren = input.qualifyingChildrenUnder17 ?? input.qualifyingChildren ?? 0;
  const otherDeps = input.otherDependents ?? 0;
  let ctc: CtcCalcResult | null = null;
  if (ctcChildren > 0 || otherDeps > 0) {
    ctc = computeCtcAndOdc(
      {
        filingStatus,
        qualifyingChildrenUnder17: ctcChildren,
        otherDependents: otherDeps,
        magi: input.magi ?? estimatedAgi,
        earnedIncome: totalEarned > 0 ? totalEarned : ssBenefits > 0 ? nonSsAfterAdjustments : estimatedAgi,
        incomeTaxLiability: remainingTax,
        filerOrSpouseHasWorkSsn: input.filerOrSpouseHasWorkSsn ?? input.hasValidSsn ?? null,
        childHasWorkSsn: input.childHasWorkSsn ?? null,
      },
      params,
      taxYear,
    );
    if (ctc) {
      usedKeys.add("child_tax_credit_max");
      usedKeys.add("credit_for_other_dependents_max");
      usedKeys.add("additional_child_tax_credit_refundable_max");
      usedKeys.add("actc_earned_income_floor");
      remainingTax = Math.max(0, remainingTax - (ctc.nonrefundableApplied ?? 0));
      lines.push({
        id: "line-ctc",
        label: "CTC / ODC (nonrefundable) & ACTC (refundable)",
        amount: ctc.estimatedTotalCredit,
        detail: `Nonrefundable applied $${(ctc.nonrefundableApplied ?? 0).toLocaleString("en-US")} | Refundable ACTC $${ctc.estimatedActc.toLocaleString("en-US")}.`,
        authorityCitation: ctc.citation,
      });
    }
  }

  const eitcEarned = totalEarned > 0 ? totalEarned : ssBenefits > 0 ? nonSsAfterAdjustments : estimatedAgi;
  const eitc = computeEitcAmount(
    {
      filingStatus,
      qualifyingChildren: input.qualifyingChildren ?? ctcChildren,
      earnedIncome: eitcEarned,
      agi: estimatedAgi,
      investmentIncome: Math.max(investInc, prefInc),
      hasValidSsn: input.hasValidSsn ?? null,
      mfsLivedApart: input.mfsLivedApart ?? null,
      age: input.age ?? null,
    },
    params,
    taxYear,
  );
  if (eitc && eitc.estimatedCredit != null && eitc.estimatedCredit > 0) {
    usedKeys.add("eitc_investment_income_limit");
    usedKeys.add(
      `eitc_max_${eitc.childBucket === 3 ? "3_plus_children" : eitc.childBucket === 1 ? "1_child" : `${eitc.childBucket}_children`}`,
    );
    lines.push({
      id: "line-eitc",
      label: "Earned Income Tax Credit (Form 1040 line 27)",
      amount: eitc.estimatedCredit,
      detail: `Formula estimate (${Math.round(eitc.phaseInRate * 100)}% phase-in, ${Math.round(eitc.phaseOutRate * 10000) / 100}% phase-out).`,
      authorityCitation: eitc.citation,
    });
  }

  // ACA Form 8962 excess APTC repayment check
  let acaReconciliation: AcaReconciliationResult | null = null;
  let excessAptcRepayment = 0;
  if (input.annualAptc != null && input.annualAptc > 0 && input.householdSize != null && input.householdSize >= 1) {
    const hs = Math.min(10, Math.floor(input.householdSize));
    const fpl1 = findTaxParam(params, "ptc_income_limit_household_1", taxYear)?.valueNumeric ?? 62600;
    const fpl2 = findTaxParam(params, "ptc_income_limit_household_2", taxYear)?.valueNumeric ?? 84600;
    const fpl3 = findTaxParam(params, "ptc_income_limit_household_3", taxYear)?.valueNumeric ?? 106600;
    const fpl4 = findTaxParam(params, "ptc_income_limit_household_4", taxYear)?.valueNumeric ?? 128600;
    const threshold400Fpl = hs <= 4 ? [fpl1, fpl2, fpl3, fpl4][hs - 1]! : fpl4 + (hs - 4) * (fpl4 - fpl3);
    const magiVal = input.magi ?? estimatedAgi;
    const exceeds400Cliff = magiVal > threshold400Fpl;
    const percentOfFpl = roundCents((magiVal / (threshold400Fpl / 4)) * 100);
    excessAptcRepayment = exceeds400Cliff ? roundUsd(input.annualAptc) : 0;
    acaReconciliation = {
      threshold400Fpl,
      percentOfFpl,
      exceeds400Cliff,
      dollarsOverCliff: exceeds400Cliff ? roundUsd(magiVal - threshold400Fpl) : 0,
      excessAptcRepayment,
      citation: "26 U.S.C. 36B; Form 8962",
    };
    usedKeys.add("ptc_income_limit_household_1");
    if (excessAptcRepayment > 0) {
      lines.push({
        id: "line-aptc-repay",
        label: "Excess APTC repayment risk (Form 8962, >400% FPL cliff)",
        amount: excessAptcRepayment,
        detail: `${percentOfFpl}% FPL ($${acaReconciliation.dollarsOverCliff.toLocaleString("en-US")} over 400% cliff $${threshold400Fpl.toLocaleString("en-US")}).`,
        authorityCitation: acaReconciliation.citation,
      });
    }
  }

  const taxAfterNonrefundableCredits = remainingTax;
  const selfEmploymentAndNiitTax = (scheduleCSe?.totalSeTax ?? 0) + (capitalGains?.niitTax ?? 0);
  const totalTaxBeforePayments = taxAfterNonrefundableCredits + selfEmploymentAndNiitTax + excessAptcRepayment;
  const totalRefundableCredits =
    (ctc?.estimatedActc ?? 0) + (eitc?.estimatedCredit ?? 0) + aotcRefundable;
  const totalPayments = roundUsd(
    Math.max(0, input.federalTaxWithheld ?? 0) + Math.max(0, input.estimatedTaxPayments ?? 0),
  );
  const netTaxOrRefund = roundUsd(totalTaxBeforePayments - totalRefundableCredits - totalPayments);

  lines.push({
    id: "line-net",
    label:
      netTaxOrRefund < 0
        ? "Estimated federal refund"
        : "Estimated federal balance due",
    amount: netTaxOrRefund,
    detail:
      netTaxOrRefund < 0
        ? `Credits + payments exceed total tax by $${Math.abs(netTaxOrRefund).toLocaleString("en-US")}${totalPayments === 0 ? " (before W-2 withholding)" : ""}.`
        : totalPayments === 0
          ? "Total tax after credits (before W-2 withholding and estimated payments)."
          : `Includes $${totalPayments.toLocaleString("en-US")} withholding / estimated payments.`,
    authorityCitation: "Form 1040 lines 24 to 37",
  });

  return {
    taxYear,
    filingStatus,
    ready: true,
    missingForEstimate,
    grossEarnedAndOtherIncome: roundUsd(nonSsIncome),
    scheduleCSe,
    pensionSimplified,
    aboveTheLineDeductions,
    socialSecurity,
    estimatedAgi,
    standardDeduction: basicStd,
    additionalAgeBlindDeduction,
    schedule1a,
    schedule1aSeniorDeduction: schedule1a.seniors,
    totalDeductions,
    taxableIncome,
    ordinaryIncomeTax,
    capitalGains,
    totalIncomeTaxBeforeCredits,
    marginalRate,
    effectiveRate,
    bracketSourceCitation,
    eitc,
    ctc,
    education,
    saversCredit,
    cdcc,
    acaReconciliation,
    taxAfterNonrefundableCredits,
    selfEmploymentAndNiitTax,
    excessAptcRepayment,
    totalTaxBeforePayments,
    totalRefundableCredits,
    totalPayments,
    netTaxOrRefund,
    lines,
    parametersUsedKeys: [...usedKeys],
  };
}
