export interface SocialSecurityTaxParams {
  baseSingle: number;
  upperSingle: number;
  baseJoint: number;
  upperJoint: number;
}

export const DEFAULT_SS_TAX_PARAMS_2026: SocialSecurityTaxParams = {
  baseSingle: 25000,
  upperSingle: 34000,
  baseJoint: 32000,
  upperJoint: 44000,
};

export type SsFilingStatus = "single" | "joint" | "mfs-apart" | "mfs-together";

export interface SocialSecurityTaxInput {
  filingStatus: SsFilingStatus;
  totalSsBenefits: number;
  otherTaxableIncome: number;
  taxExemptInterest: number;
}

export interface SocialSecurityTaxResult {
  halfBenefits: number;
  provisionalIncome: number;
  baseAmount: number;
  upperAmount: number;
  tier: "0%" | "up to 50%" | "up to 85%";
  taxableAmount: number;
  percentTaxable: number;
}

function roundCents(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Estimates taxable Social Security benefits (Form 1040 line 6b) using the
 * standard IRS Publication 915 worksheet (26 U.S.C. 86).
 */
export function estimateSocialSecurityTaxable(
  input: SocialSecurityTaxInput,
  params: SocialSecurityTaxParams = DEFAULT_SS_TAX_PARAMS_2026,
): SocialSecurityTaxResult {
  const ss = Math.max(0, Number.isFinite(input.totalSsBenefits) ? input.totalSsBenefits : 0);
  const other = Math.max(0, Number.isFinite(input.otherTaxableIncome) ? input.otherTaxableIncome : 0);
  const exempt = Math.max(0, Number.isFinite(input.taxExemptInterest) ? input.taxExemptInterest : 0);
  const halfBenefits = roundCents(ss * 0.5);
  const provisionalIncome = roundCents(other + exempt + halfBenefits);

  if (ss === 0) {
    return {
      halfBenefits: 0,
      provisionalIncome,
      baseAmount: input.filingStatus === "joint" ? params.baseJoint : input.filingStatus === "mfs-together" ? 0 : params.baseSingle,
      upperAmount: input.filingStatus === "joint" ? params.upperJoint : input.filingStatus === "mfs-together" ? 0 : params.upperSingle,
      tier: "0%",
      taxableAmount: 0,
      percentTaxable: 0,
    };
  }

  if (input.filingStatus === "mfs-together") {
    const taxableAmount = roundCents(Math.min(ss * 0.85, provisionalIncome * 0.85));
    return {
      halfBenefits,
      provisionalIncome,
      baseAmount: 0,
      upperAmount: 0,
      tier: taxableAmount > 0 ? "up to 85%" : "0%",
      taxableAmount,
      percentTaxable: roundCents((taxableAmount / ss) * 100),
    };
  }

  const baseAmount = input.filingStatus === "joint" ? params.baseJoint : params.baseSingle;
  const upperAmount = input.filingStatus === "joint" ? params.upperJoint : params.upperSingle;

  if (provisionalIncome <= baseAmount) {
    return {
      halfBenefits,
      provisionalIncome,
      baseAmount,
      upperAmount,
      tier: "0%",
      taxableAmount: 0,
      percentTaxable: 0,
    };
  }

  const tierSpread = Math.max(0, upperAmount - baseAmount);
  if (provisionalIncome <= upperAmount) {
    const taxableAmount = roundCents(Math.min(halfBenefits, (provisionalIncome - baseAmount) * 0.5));
    return {
      halfBenefits,
      provisionalIncome,
      baseAmount,
      upperAmount,
      tier: "up to 50%",
      taxableAmount,
      percentTaxable: roundCents((taxableAmount / ss) * 100),
    };
  }

  const excessOverUpper = provisionalIncome - upperAmount;
  const baseFiftyCap = Math.min(halfBenefits, tierSpread * 0.5);
  const taxableAmount = roundCents(Math.min(ss * 0.85, excessOverUpper * 0.85 + baseFiftyCap));

  return {
    halfBenefits,
    provisionalIncome,
    baseAmount,
    upperAmount,
    tier: "up to 85%",
    taxableAmount,
    percentTaxable: roundCents((taxableAmount / ss) * 100),
  };
}
