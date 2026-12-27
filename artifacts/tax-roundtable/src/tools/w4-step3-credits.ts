export interface W4Step3Input {
  isJointReturn: boolean;
  totalIncome: number;
  qualifyingChildrenUnder17: number;
  otherDependents: number;
  childTaxCreditPerChild: number;
  otherDependentCredit: number;
  otherCredits: number;
}

export interface W4Step3Result {
  overIncomeThreshold: boolean;
  incomeThreshold: number;
  step3a: number;
  step3b: number;
  otherCredits: number;
  step3Total: number;
}

const cleanCount = (value: number) =>
  Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;

const cleanAmount = (value: number) =>
  Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;

/**
 * Computes the 2027 Form W-4 Step 3 (Credits) total using DB-supplied credit amounts.
 */
export function calculateW4Step3(input: W4Step3Input): W4Step3Result {
  const incomeThreshold = input.isJointReturn ? 400_000 : 200_000;
  const overIncomeThreshold = cleanAmount(input.totalIncome) > incomeThreshold;

  const step3a = overIncomeThreshold
    ? 0
    : cleanCount(input.qualifyingChildrenUnder17) * cleanAmount(input.childTaxCreditPerChild);
  const step3b = overIncomeThreshold
    ? 0
    : cleanCount(input.otherDependents) * cleanAmount(input.otherDependentCredit);
  const otherCredits = cleanAmount(input.otherCredits);

  return {
    overIncomeThreshold,
    incomeThreshold,
    step3a,
    step3b,
    otherCredits,
    step3Total: step3a + step3b + otherCredits,
  };
}
