/** Zero-PII gig, cash, and rideshare Schedule C scope & 2026 split-year mileage calculator (Tool C6). */

export interface ScheduleCParams {
  firstHalfCentsPerMile: number;
  secondHalfCentsPerMile: number;
  expenseLimit: number;
}

export const DEFAULT_SCHEDULE_C_PARAMS_2026: ScheduleCParams = {
  firstHalfCentsPerMile: 72.5,
  secondHalfCentsPerMile: 76,
  expenseLimit: 50_000,
};

export interface ScheduleCOutOfScopeFlags {
  inventoryOrCogs: boolean;
  employeesOrContractLabor: boolean;
  homeOffice: boolean;
  actualVehicleOrDepreciation: boolean;
  multipleBusinessesOverLimit: boolean;
}

export interface ScheduleCInput {
  grossReceipts: number;
  firstHalfMiles: number;
  secondHalfMiles: number;
  otherExpenses: number;
  flags: ScheduleCOutOfScopeFlags;
}

export interface ScheduleCResult {
  firstHalfMileageDeduction: number;
  secondHalfMileageDeduction: number;
  totalMileageDeduction: number;
  totalExpenses: number;
  netProfitOrLoss: number;
  inScope: boolean;
  reasonsOutOfScope: string[];
}

const roundCents = (value: number) => Math.round(value * 100) / 100;

export function evaluateScheduleC(
  input: ScheduleCInput,
  params: ScheduleCParams = DEFAULT_SCHEDULE_C_PARAMS_2026,
): ScheduleCResult {
  const grossReceipts = Math.max(0, input.grossReceipts);
  const firstHalfMiles = Math.max(0, input.firstHalfMiles);
  const secondHalfMiles = Math.max(0, input.secondHalfMiles);
  const otherExpenses = Math.max(0, input.otherExpenses);

  const firstHalfMileageDeduction = roundCents(
    (firstHalfMiles * params.firstHalfCentsPerMile) / 100,
  );
  const secondHalfMileageDeduction = roundCents(
    (secondHalfMiles * params.secondHalfCentsPerMile) / 100,
  );
  const totalMileageDeduction = roundCents(
    firstHalfMileageDeduction + secondHalfMileageDeduction,
  );
  const totalExpenses = roundCents(totalMileageDeduction + otherExpenses);
  const netProfitOrLoss = roundCents(grossReceipts - totalExpenses);

  const reasonsOutOfScope: string[] = [];
  if (totalExpenses > params.expenseLimit) {
    reasonsOutOfScope.push(
      `Total business expenses exceed the $${params.expenseLimit.toLocaleString("en-US")} VITA scope limit.`,
    );
  }
  if (netProfitOrLoss < 0) {
    reasonsOutOfScope.push("Schedule C shows a net loss (out of scope for VITA/TCE).");
  }
  if (input.flags.inventoryOrCogs) {
    reasonsOutOfScope.push("Inventory or cost of goods sold (COGS) is out of scope.");
  }
  if (input.flags.employeesOrContractLabor) {
    reasonsOutOfScope.push("Employees or contract labor (Form 1099-NEC issued) is out of scope.");
  }
  if (input.flags.homeOffice) {
    reasonsOutOfScope.push("Business use of home deduction is out of scope.");
  }
  if (input.flags.actualVehicleOrDepreciation) {
    reasonsOutOfScope.push("Actual vehicle expenses or depreciation (Form 4562) are out of scope.");
  }
  if (input.flags.multipleBusinessesOverLimit) {
    reasonsOutOfScope.push("Multiple businesses with combined expenses over the VITA limit are out of scope.");
  }

  return {
    firstHalfMileageDeduction,
    secondHalfMileageDeduction,
    totalMileageDeduction,
    totalExpenses,
    netProfitOrLoss,
    inScope: reasonsOutOfScope.length === 0,
    reasonsOutOfScope,
  };
}
