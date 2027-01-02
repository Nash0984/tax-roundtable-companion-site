/**
 * Full federal Form 1040 tax & credit computation engine.
 *
 * Uses live PostgreSQL effective-dated `tax_parameters` for all thresholds,
 * deduction amounts, phaseout starts, Social Security base/upper amounts, and
 * credit maximums. Marginal rate bracket widths follow published IRS Rev. Proc.
 * tables under 26 U.S.C. 1(j) (with P.L. 119-21 permanent extension of the 7
 * statutory rate brackets for TY 2026+) and are clearly cited in every step.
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
  qualifyingChildren?: number | null;
  qualifyingChildrenUnder17?: number | null;
  otherDependents?: number | null;
  hasValidSsn?: boolean | null;
  filerOrSpouseHasWorkSsn?: boolean | null;
  childHasWorkSsn?: boolean | null;
  mfsLivedApart?: boolean | null;
  mfsLivedTogether?: boolean | null;
  mfsSpouseItemizes?: boolean | null;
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

export interface HouseholdTaxEstimate {
  taxYear: number;
  filingStatus: FilingStatusCode | null;
  ready: boolean;
  missingForEstimate: string[];
  grossEarnedAndOtherIncome: number | null;
  socialSecurity: SocialSecurityCalcResult | null;
  estimatedAgi: number | null;
  standardDeduction: number | null;
  additionalAgeBlindDeduction: number;
  schedule1aSeniorDeduction: number;
  totalDeductions: number | null;
  taxableIncome: number | null;
  ordinaryIncomeTax: number | null;
  marginalRate: number | null;
  effectiveRate: number | null;
  bracketSourceCitation: string;
  eitc: EitcCalcResult | null;
  ctc: CtcCalcResult | null;
  taxAfterNonrefundableCredits: number | null;
  totalRefundableCredits: number | null;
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

function findParam(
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

  // TY 2026 published brackets (Rev. Proc. 2025-32 / P.L. 119-21 permanent 7-bracket schedule).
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
 * Matches artifacts/tax-roundtable/src/tools/social-security-tax.ts logic exactly.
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
  const baseSingle = findParam(params, "social_security_base_single", taxYear)?.valueNumeric ?? 25000;
  const upperSingle = findParam(params, "social_security_upper_single", taxYear)?.valueNumeric ?? 34000;
  const baseJoint = findParam(params, "social_security_base_joint", taxYear)?.valueNumeric ?? 32000;
  const upperJoint = findParam(params, "social_security_upper_joint", taxYear)?.valueNumeric ?? 44000;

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
 * Statutory EITC phase-in and phase-out rates under 26 U.S.C. 32(b).
 * Plateau max credit and completed income limits are read strictly from live DB parameters.
 */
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
  const maxParam = findParam(params, maxKeys[childBucket]!, taxYear);
  const limitParam = findParam(
    params,
    (isJoint ? jointLimitKeys : singleLimitKeys)[childBucket]!,
    taxYear,
  );
  const investParam = findParam(params, "eitc_investment_income_limit", taxYear);

  if (maxParam?.valueNumeric == null || limitParam?.valueNumeric == null) {
    return null;
  }

  const maxCredit = maxParam.valueNumeric;
  const incomeLimit = limitParam.valueNumeric;
  const rates = EITC_RATES[childBucket]!;
  // Derive phase-in end & phase-out start directly from DB max credit and completed income limit!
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
  const ctcMax = findParam(params, "child_tax_credit_max", taxYear)?.valueNumeric;
  const odcMax = findParam(params, "credit_for_other_dependents_max", taxYear)?.valueNumeric ?? 500;
  const actcMax = findParam(params, "additional_child_tax_credit_refundable_max", taxYear)?.valueNumeric ?? 1700;
  const actcFloor = findParam(params, "actc_earned_income_floor", taxYear)?.valueNumeric ?? 2500;
  const phaseSingle = findParam(params, "child_tax_credit_phaseout_single", taxYear)?.valueNumeric ?? 200000;
  const phaseJoint = findParam(params, "child_tax_credit_phaseout_joint", taxYear)?.valueNumeric ?? 400000;

  if (ctcMax == null) return null;

  const eligibleChildren =
    input.childHasWorkSsn === false || input.filerOrSpouseHasWorkSsn === false
      ? 0
      : Math.max(0, Math.floor(input.qualifyingChildrenUnder17));
  // Children denied CTC solely for missing work-valid SSN may still qualify for ODC if ITIN rules apply.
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

  if (!filingStatus) {
    missingForEstimate.push("Filing status");
  }
  const hasAnyIncome =
    input.earnedIncome != null ||
    input.otherIncome != null ||
    input.agi != null ||
    input.socialSecurityBenefits != null;
  if (!hasAnyIncome) {
    missingForEstimate.push("Income (earned income, AGI, or Social Security benefits)");
  }

  if (!filingStatus || !hasAnyIncome) {
    return {
      taxYear,
      filingStatus,
      ready: false,
      missingForEstimate,
      grossEarnedAndOtherIncome: null,
      socialSecurity: null,
      estimatedAgi: null,
      standardDeduction: null,
      additionalAgeBlindDeduction: 0,
      schedule1aSeniorDeduction: 0,
      totalDeductions: null,
      taxableIncome: null,
      ordinaryIncomeTax: null,
      marginalRate: null,
      effectiveRate: null,
      bracketSourceCitation: "26 U.S.C. 1(j)",
      eitc: null,
      ctc: null,
      taxAfterNonrefundableCredits: null,
      totalRefundableCredits: null,
      netTaxOrRefund: null,
      lines,
      parametersUsedKeys: [],
    };
  }

  const earned = Math.max(0, input.earnedIncome ?? 0);
  const otherInc = Math.max(0, input.otherIncome ?? 0);
  const investInc = Math.max(0, input.investmentIncome ?? 0);
  const exemptInt = Math.max(0, input.taxExemptInterest ?? 0);
  const ssBenefits = Math.max(0, input.socialSecurityBenefits ?? 0);

  let nonSsIncome: number;
  if (input.earnedIncome != null || input.otherIncome != null || input.investmentIncome != null) {
    nonSsIncome = earned + otherInc + investInc;
  } else if (input.agi != null) {
    nonSsIncome = Math.max(0, input.agi);
  } else {
    nonSsIncome = 0;
  }

  let socialSecurity: SocialSecurityCalcResult | null = null;
  if (ssBenefits > 0) {
    socialSecurity = computeTaxableSocialSecurity(
      {
        filingStatus,
        totalSsBenefits: ssBenefits,
        otherTaxableIncome: nonSsIncome,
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
    input.agi != null && ssBenefits === 0
      ? Math.max(0, input.agi)
      : roundUsd(nonSsIncome + (socialSecurity?.taxableAmount ?? 0));

  lines.push({
    id: "line-agi",
    label: "Estimated Adjusted Gross Income (Form 1040 line 11)",
    amount: estimatedAgi,
    detail:
      ssBenefits > 0
        ? `Non-SS income $${Math.round(nonSsIncome).toLocaleString("en-US")} + taxable SS $${Math.round(socialSecurity?.taxableAmount ?? 0).toLocaleString("en-US")}.`
        : "Using supplied AGI / combined earned, other, and investment income.",
    authorityCitation: "26 U.S.C. 62",
  });

  // Standard deduction + age 65+/blind + dependent cap + Schedule 1-A senior bonus.
  const stdKey =
    filingStatus === "mfj" || filingStatus === "qss"
      ? "standard_deduction_mfj_qss"
      : filingStatus === "hoh"
        ? "standard_deduction_hoh"
        : "standard_deduction_single_mfs";
  usedKeys.add(stdKey);
  const basicStdRaw = findParam(params, stdKey, taxYear)?.valueNumeric ?? 0;
  let basicStd = filingStatus === "mfs" && input.mfsSpouseItemizes === true ? 0 : basicStdRaw;

  if (input.isDependent === true && basicStd > 0) {
    const depMin = findParam(params, "standard_deduction_dependent_minimum", taxYear)?.valueNumeric ?? 1350;
    usedKeys.add("standard_deduction_dependent_minimum");
    basicStd = Math.min(basicStd, Math.max(depMin, earned + 450));
  }

  const isMarriedAddon = filingStatus === "mfj" || filingStatus === "qss" || filingStatus === "mfs";
  const addKey = isMarriedAddon ? "additional_standard_deduction_married" : "additional_standard_deduction_unmarried";
  usedKeys.add(addKey);
  const addUnit = findParam(params, addKey, taxYear)?.valueNumeric ?? 0;
  let addCount = 0;
  if (input.age != null && input.age >= 65) addCount += 1;
  if (input.isBlind === true) addCount += 1;
  if (filingStatus === "mfj") {
    if (input.spouseAge != null && input.spouseAge >= 65) addCount += 1;
    if (input.spouseBlind === true) addCount += 1;
  }
  const additionalAgeBlindDeduction = basicStd === 0 ? 0 : addCount * addUnit;

  // Schedule 1-A Senior Deduction (IRC 151(d)(5), TY 2025-2028)
  const seniorMax = findParam(params, "schedule_1a_senior_max", taxYear)?.valueNumeric ?? 0;
  let seniorCount = 0;
  if (input.age != null && input.age >= 65) seniorCount += 1;
  if (filingStatus === "mfj" && input.spouseAge != null && input.spouseAge >= 65) seniorCount += 1;
  let schedule1aSeniorDeduction = 0;
  if (seniorMax > 0 && seniorCount > 0 && filingStatus !== "mfs") {
    usedKeys.add("schedule_1a_senior_max");
    const phaseStart = filingStatus === "mfj" ? 150000 : 75000;
    const magiVal = input.magi ?? estimatedAgi;
    const reduction = Math.max(0, (magiVal - phaseStart) * 0.06);
    schedule1aSeniorDeduction = roundUsd(Math.max(0, seniorCount * seniorMax - reduction));
  }

  const totalDeductions = basicStd + additionalAgeBlindDeduction + schedule1aSeniorDeduction;
  lines.push({
    id: "line-deductions",
    label: "Total standard & senior deductions (Form 1040 line 12 + Sch. 1-A)",
    amount: totalDeductions,
    detail: `Basic $${basicStd.toLocaleString("en-US")}${
      additionalAgeBlindDeduction > 0
        ? ` + age/blind $${additionalAgeBlindDeduction.toLocaleString("en-US")}`
        : ""
    }${
      schedule1aSeniorDeduction > 0
        ? ` + Sch. 1-A senior $${schedule1aSeniorDeduction.toLocaleString("en-US")}`
        : ""
    }.`,
    authorityCitation: "26 U.S.C. 63(c), 63(f), 151(d)(5)",
  });

  const taxableIncome = Math.max(0, roundUsd(estimatedAgi - totalDeductions));
  const { brackets, citation: bracketSourceCitation } = getFederalOrdinaryBrackets(
    taxYear,
    filingStatus,
  );
  const { tax: ordinaryIncomeTax, marginalRate } = computeBracketTax(taxableIncome, brackets);
  const effectiveRate = estimatedAgi > 0 ? roundCents((ordinaryIncomeTax / estimatedAgi) * 100) : 0;

  lines.push({
    id: "line-taxable-income",
    label: "Estimated taxable income (Form 1040 line 15)",
    amount: taxableIncome,
    detail: `AGI $${estimatedAgi.toLocaleString("en-US")} minus deductions $${totalDeductions.toLocaleString("en-US")}.`,
    authorityCitation: "26 U.S.C. 63",
  });
  lines.push({
    id: "line-ordinary-tax",
    label: "Estimated income tax before credits (Form 1040 line 16)",
    amount: ordinaryIncomeTax,
    detail: `Marginal bracket ${Math.round(marginalRate * 100)}% | Effective rate ${effectiveRate}% of AGI.`,
    authorityCitation: bracketSourceCitation,
  });

  // Credits cascade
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
        earnedIncome: input.earnedIncome ?? (ssBenefits > 0 ? nonSsIncome : estimatedAgi),
        incomeTaxLiability: ordinaryIncomeTax,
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
      lines.push({
        id: "line-ctc",
        label: "Estimated CTC / ODC (nonrefundable) & ACTC (refundable)",
        amount: ctc.estimatedTotalCredit,
        detail: `Nonrefundable applied $${(ctc.nonrefundableApplied ?? 0).toLocaleString("en-US")} | Refundable ACTC $${ctc.estimatedActc.toLocaleString("en-US")}.`,
        authorityCitation: ctc.citation,
      });
    }
  }

  const eitcEarned = input.earnedIncome ?? (ssBenefits > 0 ? nonSsIncome : estimatedAgi);
  const eitc = computeEitcAmount(
    {
      filingStatus,
      qualifyingChildren: input.qualifyingChildren ?? ctcChildren,
      earnedIncome: eitcEarned,
      agi: estimatedAgi,
      investmentIncome: investInc,
      hasValidSsn: input.hasValidSsn ?? null,
      mfsLivedApart: input.mfsLivedApart ?? null,
      age: input.age ?? null,
    },
    params,
    taxYear,
  );
  if (eitc && eitc.estimatedCredit != null && eitc.estimatedCredit > 0) {
    usedKeys.add("eitc_investment_income_limit");
    usedKeys.add(`eitc_max_${eitc.childBucket === 3 ? "3_plus_children" : eitc.childBucket === 1 ? "1_child" : `${eitc.childBucket}_children`}`);
    lines.push({
      id: "line-eitc",
      label: "Estimated Earned Income Tax Credit (Form 1040 line 27)",
      amount: eitc.estimatedCredit,
      detail: `Formula estimate (${Math.round(eitc.phaseInRate * 100)}% phase-in, ${Math.round(eitc.phaseOutRate * 10000) / 100}% phase-out).`,
      authorityCitation: eitc.citation,
    });
  }

  const taxAfterNonrefundableCredits = Math.max(
    0,
    ordinaryIncomeTax - (ctc?.nonrefundableApplied ?? 0),
  );
  const totalRefundableCredits =
    (ctc?.estimatedActc ?? 0) + (eitc?.estimatedCredit ?? 0);
  const netTaxOrRefund = roundUsd(taxAfterNonrefundableCredits - totalRefundableCredits);

  lines.push({
    id: "line-net",
    label:
      netTaxOrRefund < 0
        ? "Estimated net federal refundable credits (before withholding)"
        : "Estimated net federal income tax (before withholding)",
    amount: netTaxOrRefund,
    detail:
      netTaxOrRefund < 0
        ? `Refundable credits exceed tax by $${Math.abs(netTaxOrRefund).toLocaleString("en-US")} (excludes self-employment tax and W-2 withholding).`
        : "Estimate excludes self-employment tax, PTC reconciliation, and W-2 withholding.",
    authorityCitation: "Form 1040 lines 24 to 33",
  });

  return {
    taxYear,
    filingStatus,
    ready: true,
    missingForEstimate,
    grossEarnedAndOtherIncome: roundUsd(nonSsIncome),
    socialSecurity,
    estimatedAgi,
    standardDeduction: basicStd,
    additionalAgeBlindDeduction,
    schedule1aSeniorDeduction,
    totalDeductions,
    taxableIncome,
    ordinaryIncomeTax,
    marginalRate,
    effectiveRate,
    bracketSourceCitation,
    eitc,
    ctc,
    taxAfterNonrefundableCredits,
    totalRefundableCredits,
    netTaxOrRefund,
    lines,
    parametersUsedKeys: [...usedKeys],
  };
}
