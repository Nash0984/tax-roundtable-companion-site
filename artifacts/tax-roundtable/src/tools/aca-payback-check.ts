/** Zero-PII 2026 Form 1095-A / Form 8962 uncapped APTC payback shock estimator (Tool C4). */

export type HsaCoverage = "none" | "self" | "family";

export interface AcaPaybackParams {
  /** 400% FPL for household size 1 to 4 in 48 contiguous states and DC. */
  fpl400Base: [number, number, number, number];
  /** Added per person above household size 4 at 400% FPL. */
  fpl400ExtraPerson: number;
  iraLimitUnder50: number;
  iraLimit50Plus: number;
  hsaLimitSelf: number;
  hsaLimitFamily: number;
  /** Added to self or family HSA limit when eligible individual is age 55 or older. */
  hsaCatchUp55Plus?: number;
}

export const DEFAULT_ACA_PAYBACK_PARAMS_2026: AcaPaybackParams = {
  fpl400Base: [62_600, 84_600, 106_600, 128_600],
  fpl400ExtraPerson: 22_000,
  iraLimitUnder50: 7_500,
  iraLimit50Plus: 8_600,
  hsaLimitSelf: 4_400,
  hsaLimitFamily: 8_750,
  hsaCatchUp55Plus: 1_000,
};

export interface AcaPaybackInput {
  householdSize: number;
  magi: number;
  annualAptc: number;
  age50OrOlder: boolean;
  hsaCoverage: HsaCoverage;
  age55OrOlderForHsa?: boolean;
}

export interface AcaPaybackResult {
  threshold400Fpl: number;
  percentOfFpl: number;
  exceeds400Cliff: boolean;
  dollarsOverCliff: number;
  fullAptcAtRisk: number;
  maxIraDeduction: number;
  maxHsaDeduction: number;
  maxCombinedMitigation: number;
  canMitigateWithIraOnly: boolean;
  canMitigateWithHsaOnly: boolean;
  canMitigateCombined: boolean;
}

export function fpl400Threshold(
  householdSize: number,
  params: AcaPaybackParams = DEFAULT_ACA_PAYBACK_PARAMS_2026,
): number {
  const clamped = Math.max(1, Math.min(10, Math.floor(householdSize)));
  if (clamped <= 4) return params.fpl400Base[clamped - 1]!;
  return params.fpl400Base[3] + (clamped - 4) * params.fpl400ExtraPerson;
}

export function evaluateAcaPayback(
  input: AcaPaybackInput,
  params: AcaPaybackParams = DEFAULT_ACA_PAYBACK_PARAMS_2026,
): AcaPaybackResult {
  const threshold400Fpl = fpl400Threshold(input.householdSize, params);
  const magi = Math.max(0, input.magi);
  const annualAptc = Math.max(0, input.annualAptc);
  const fpl100 = threshold400Fpl / 4;
  const percentOfFpl = fpl100 > 0 ? Math.round((magi / fpl100) * 1000) / 10 : 0;
  const exceeds400Cliff = magi > threshold400Fpl;
  const dollarsOverCliff = exceeds400Cliff ? Math.round((magi - threshold400Fpl) * 100) / 100 : 0;
  const maxIraDeduction = input.age50OrOlder ? params.iraLimit50Plus : params.iraLimitUnder50;
  const hsaCatchUp = input.age55OrOlderForHsa ? (params.hsaCatchUp55Plus ?? 1_000) : 0;
  const maxHsaDeduction =
    input.hsaCoverage === "self"
      ? params.hsaLimitSelf + hsaCatchUp
      : input.hsaCoverage === "family"
        ? params.hsaLimitFamily + hsaCatchUp
        : 0;
  const maxCombinedMitigation = maxIraDeduction + maxHsaDeduction;

  return {
    threshold400Fpl,
    percentOfFpl,
    exceeds400Cliff,
    dollarsOverCliff,
    fullAptcAtRisk: exceeds400Cliff ? annualAptc : 0,
    maxIraDeduction,
    maxHsaDeduction,
    maxCombinedMitigation,
    canMitigateWithIraOnly: exceeds400Cliff && dollarsOverCliff <= maxIraDeduction,
    canMitigateWithHsaOnly: exceeds400Cliff && maxHsaDeduction > 0 && dollarsOverCliff <= maxHsaDeduction,
    canMitigateCombined: exceeds400Cliff && dollarsOverCliff <= maxCombinedMitigation,
  };
}
