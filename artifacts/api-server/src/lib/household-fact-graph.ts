/**
 * Unified Household Fact Graph & multi-turn persistent fact accumulator.
 *
 * Cascades shared facts (filing status, income, Schedule C/SE, 1099-R pension,
 * Social Security benefits, Schedule 1-A deductions, capital gains, dependents,
 * age, citizenship/SSN flags, MFS separation, education, Saver's, CDCC, ACA
 * APTC, SPT days, hardship, and withholding) across ALL 18 neurosymbolic
 * statutory rule modules AND the full Form 1040 computation engine in a single pass.
 */

import {
  detectRuleAndFactsFromQuestion,
  evaluateNeurosymbolicRuleById,
  RULE_CATALOG,
  type FilingStatusCode,
  type RuleEvaluationTrace,
  type RuleId,
  type StructuredRuleFacts,
  type TaxParameterInputRow,
} from "./neurosymbolic-rules";
import {
  computeHouseholdTaxEstimate,
  type HouseholdTaxEstimate,
} from "./tax-computation-engine";

export interface FactStateEntry {
  key: string;
  label: string;
  value: string;
  rawValue: string | number | boolean;
  origin: "extracted" | "user_input";
}

export interface HouseholdCascadeEdge {
  from: string;
  to: string;
  effect: string;
}

export interface HouseholdGraphEvaluation {
  taxYear: number;
  activeFacts: FactStateEntry[];
  taxEstimate: HouseholdTaxEstimate;
  ruleTraces: RuleEvaluationTrace[];
  cascadeEdges: HouseholdCascadeEdge[];
  priorityMissingFacts: { fact: string; unlocksRules: string[] }[];
  verdictSummary: {
    passedCount: number;
    failedCount: number;
    conditionalCount: number;
    needsFactsCount: number;
  };
}

const FACT_LABELS: Record<string, string> = {
  filingStatus: "Filing status",
  age: "Primary filer age",
  spouseAge: "Spouse age",
  isBlind: "Primary filer blind",
  spouseBlind: "Spouse blind",
  isDependent: "Claimed as dependent",
  agi: "AGI",
  magi: "Modified AGI",
  earnedIncome: "Earned income",
  otherIncome: "Other taxable income",
  taxExemptInterest: "Tax-exempt interest",
  investmentIncome: "Investment income",
  socialSecurityBenefits: "Social Security benefits",
  scheduleCExpenses: "Schedule C expenses",
  hasNetLoss: "Schedule C net loss",
  qualifyingChildren: "Qualifying children",
  qualifyingChildrenUnder17: "Children under 17",
  otherDependents: "Other dependents",
  hasValidSsn: "Work-valid SSN",
  filerOrSpouseHasWorkSsn: "Filer/spouse work SSN",
  childHasWorkSsn: "Child work SSN",
  mfsLivedTogether: "MFS lived together",
  mfsLivedApart: "MFS lived apart 6+ mo",
  mfsSpouseItemizes: "MFS spouse itemizes",
  daysCurrentYear: "Days present (current yr)",
  daysPriorYear1: "Days present (prior yr 1)",
  daysPriorYear2: "Days present (prior yr 2)",
  isExemptVisa: "Exempt visa (F/J/M/Q)",
  householdSize: "Household size",
  cannotPayLiving: "Basic living hardship",
  expectingRefundWithDebt: "Expecting refund w/ debt",
  hasCreditBan: "Prior credit ban",
  creditBanYears: "Credit ban duration",
  deficiencyAmount: "Disputed tax amount",
  // Extended Schedule 1-A, Schedule C/SE, 1099-R, QDCG, Credits, ACA & Payments
  qualifiedDividendsAndLtcg: "Qualified dividends & LTCG",
  qualifiedTips: "Qualified tips (Sch. 1-A)",
  qualifiedOvertime: "Qualified overtime (Sch. 1-A)",
  carLoanInterest: "US-assembled car loan interest",
  scheduleCGrossReceipts: "Schedule C gross receipts",
  scheduleCFirstHalfMiles: "Schedule C miles (Jan-Jun)",
  scheduleCSecondHalfMiles: "Schedule C miles (Jul-Dec)",
  scheduleCOtherExpenses: "Schedule C other expenses",
  traditionalIraContribution: "Traditional IRA contribution",
  hsaContribution: "HSA contribution",
  pensionGross: "1099-R gross distribution",
  pensionPlanCost: "1099-R employee cost (Box 9b)",
  pensionPreviouslyRecovered: "1099-R previously recovered",
  pensionStartAge: "1099-R start age",
  pensionMonthsPaid: "1099-R months paid",
  pensionJoint: "1099-R joint-and-survivor",
  educationExpenses: "Qualified education expenses",
  aotcEligible: "AOTC eligible (first 4 yrs)",
  retirementContributionForSavers: "Saver's Credit contribution",
  dependentCareExpenses: "Dependent care expenses",
  dependentCareCount: "Qualifying care persons",
  annualAptc: "Annual APTC (Form 1095-A)",
  federalTaxWithheld: "Federal tax withheld",
  estimatedTaxPayments: "Estimated tax payments",
  // Filing status, dependent qualifier, PRWORA & deadline tree flags
  marriedAtYearEnd: "Married at year end",
  fileJointly: "Filing jointly",
  spouseDiedInPrior2Years: "Spouse died in prior 2 yrs",
  hasHohQualifyingPerson: "Has HoH qualifying person",
  paidOverHalfHomeCost: "Paid over half home cost",
  personCitizenOrResident: "US citizen or resident",
  meetsChildRelationship: "Meets child relationship test",
  livedWithFilerOverHalfYear: "Lived w/ filer over 6 mo",
  depGrossIncome: "Dependent gross income",
  filerProvidedOverHalfSupport: "Filer paid over half support",
  spouseHasWorkSsn: "Spouse work-valid SSN",
  claimTaxYear: "Tax year being claimed",
  hadExtension: "Had valid extension",
};

const VALID_FILING_STATUSES = new Set<FilingStatusCode>([
  "single",
  "mfj",
  "qss",
  "hoh",
  "mfs",
]);

function formatFactValue(key: string, val: string | number | boolean): string {
  if (typeof val === "boolean") return val ? "Yes" : "No";
  if (key === "filingStatus") {
    const map: Record<string, string> = {
      single: "Single",
      mfj: "Married Filing Jointly",
      qss: "Qualifying Surviving Spouse",
      hoh: "Head of Household",
      mfs: "Married Filing Separately",
    };
    return map[String(val)] ?? String(val);
  }
  if (typeof val === "number") {
    if (
      /agi|income|benefits|expenses|amount|interest|tips|overtime|receipts|contribution|gross|cost|recovered|aptc|withheld|payments|ltcg/i.test(key)
    ) {
      return `$${Math.round(val).toLocaleString("en-US")}`;
    }
    return String(val);
  }
  return String(val);
}

export function cleanStructuredFacts(raw: unknown): StructuredRuleFacts {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const cleaned: StructuredRuleFacts = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!Object.prototype.hasOwnProperty.call(FACT_LABELS, key)) continue;
    if (value === null || value === undefined || value === "") continue;
    if (typeof value === "boolean") {
      cleaned[key] = value;
    } else if (typeof value === "number" && Number.isFinite(value)) {
      cleaned[key] = value;
    } else if (typeof value === "string") {
      const trimmed = value.trim().slice(0, 80);
      if (trimmed.length > 0) {
        if (key === "filingStatus") {
          const lower = trimmed.toLowerCase() as FilingStatusCode;
          if (VALID_FILING_STATUSES.has(lower)) cleaned[key] = lower;
        } else {
          cleaned[key] = trimmed;
        }
      }
    }
  }
  return cleaned;
}

export function mergeFactState(
  base: StructuredRuleFacts,
  incoming: StructuredRuleFacts,
  baseOrigins: Map<string, "extracted" | "user_input"> = new Map(),
  incomingOrigin: "extracted" | "user_input" = "extracted",
): { facts: StructuredRuleFacts; origins: Map<string, "extracted" | "user_input"> } {
  const facts: StructuredRuleFacts = { ...base };
  const origins = new Map<string, "extracted" | "user_input">(baseOrigins);
  for (const [key, value] of Object.entries(incoming)) {
    if (value === null || value === undefined || value === "") continue;
    facts[key] = value;
    origins.set(key, incomingOrigin);
  }
  return { facts, origins };
}

export function extractFactsFromConversation(
  question: string,
  history: readonly { question: string; answer?: string }[] = [],
  clientFactState?: StructuredRuleFacts,
): {
  primaryRuleId: RuleId | null;
  facts: StructuredRuleFacts;
  origins: Map<string, "extracted" | "user_input">;
  factEntries: FactStateEntry[];
} {
  let facts: StructuredRuleFacts = {};
  let origins = new Map<string, "extracted" | "user_input">();
  let lastRuleId: RuleId | null = null;

  // 1. Seed from explicit client-supplied structured fact state.
  const cleanedClient = cleanStructuredFacts(clientFactState);
  ({ facts, origins } = mergeFactState(facts, cleanedClient, origins, "user_input"));

  // 2. Replay prior user turns chronologically so later turns override earlier facts cleanly.
  for (const turn of history.slice(-6)) {
    const detected = detectRuleAndFactsFromQuestion(turn.question);
    if (detected.ruleId) lastRuleId = detected.ruleId;
    ({ facts, origins } = mergeFactState(facts, detected.facts, origins, "extracted"));
  }

  // 3. Apply the latest user question.
  const current = detectRuleAndFactsFromQuestion(question);
  ({ facts, origins } = mergeFactState(facts, current.facts, origins, "extracted"));
  const primaryRuleId = current.ruleId ?? lastRuleId;

  const factEntries = toFactEntries(facts, origins);
  return { primaryRuleId, facts, origins, factEntries };
}

export function toFactEntries(
  facts: StructuredRuleFacts,
  origins: Map<string, "extracted" | "user_input"> = new Map(),
): FactStateEntry[] {
  const entries: FactStateEntry[] = [];
  for (const [key, rawValue] of Object.entries(facts)) {
    if (rawValue === null || rawValue === undefined || rawValue === "") continue;
    if (typeof rawValue !== "string" && typeof rawValue !== "number" && typeof rawValue !== "boolean") {
      continue;
    }
    entries.push({
      key,
      label: FACT_LABELS[key] ?? key,
      value: formatFactValue(key, rawValue),
      rawValue,
      origin: origins.get(key) ?? "user_input",
    });
  }
  return entries;
}

function asNum(v: StructuredRuleFacts[string]): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
  return null;
}

function asBool(v: StructuredRuleFacts[string]): boolean | null {
  if (typeof v === "boolean") return v;
  if (v === "true") return true;
  if (v === "false") return false;
  return null;
}

function asFilingStatus(v: StructuredRuleFacts[string]): FilingStatusCode | null {
  if (typeof v !== "string") return null;
  const lower = v.toLowerCase() as FilingStatusCode;
  return VALID_FILING_STATUSES.has(lower) ? lower : null;
}

/**
 * Evaluates ALL 18 statutory rule modules plus the full Form 1040 computation
 * engine with cascaded derived facts (e.g., Schedule C net profit and half-SE
 * deduction, 1099-R Simplified Method taxable pension, taxable Social Security,
 * and above-the-line deductions flow into AGI, which then drives VITA scope,
 * EITC, CTC, Schedule 1-A, Education, Saver's, CDCC, and ACA Form 8962).
 */
export function evaluateHouseholdGraph(
  taxYear: number,
  params: readonly TaxParameterInputRow[],
  rawFacts: StructuredRuleFacts,
  origins: Map<string, "extracted" | "user_input"> = new Map(),
): HouseholdGraphEvaluation {
  const facts = cleanStructuredFacts(rawFacts);
  const filingStatus = asFilingStatus(facts.filingStatus);
  const age = asNum(facts.age);
  const spouseAge = asNum(facts.spouseAge);

  const taxEstimate = computeHouseholdTaxEstimate(
    {
      taxYear,
      filingStatus,
      age,
      spouseAge,
      isBlind: asBool(facts.isBlind),
      spouseBlind: asBool(facts.spouseBlind),
      isDependent: asBool(facts.isDependent),
      earnedIncome: asNum(facts.earnedIncome),
      agi: asNum(facts.agi),
      magi: asNum(facts.magi),
      otherIncome: asNum(facts.otherIncome),
      taxExemptInterest: asNum(facts.taxExemptInterest),
      socialSecurityBenefits: asNum(facts.socialSecurityBenefits),
      investmentIncome: asNum(facts.investmentIncome),
      qualifiedDividendsAndLtcg: asNum(facts.qualifiedDividendsAndLtcg),
      qualifyingChildren: asNum(facts.qualifyingChildren),
      qualifyingChildrenUnder17: asNum(facts.qualifyingChildrenUnder17),
      otherDependents: asNum(facts.otherDependents),
      hasValidSsn: asBool(facts.hasValidSsn),
      filerOrSpouseHasWorkSsn: asBool(facts.filerOrSpouseHasWorkSsn),
      childHasWorkSsn: asBool(facts.childHasWorkSsn),
      mfsLivedApart: asBool(facts.mfsLivedApart),
      mfsLivedTogether: asBool(facts.mfsLivedTogether),
      mfsSpouseItemizes: asBool(facts.mfsSpouseItemizes),
      qualifiedTips: asNum(facts.qualifiedTips),
      qualifiedOvertime: asNum(facts.qualifiedOvertime),
      carLoanInterest: asNum(facts.carLoanInterest),
      scheduleCGrossReceipts: asNum(facts.scheduleCGrossReceipts),
      scheduleCFirstHalfMiles: asNum(facts.scheduleCFirstHalfMiles),
      scheduleCSecondHalfMiles: asNum(facts.scheduleCSecondHalfMiles),
      scheduleCOtherExpenses: asNum(facts.scheduleCOtherExpenses),
      scheduleCExpenses: asNum(facts.scheduleCExpenses),
      traditionalIraContribution: asNum(facts.traditionalIraContribution),
      hsaContribution: asNum(facts.hsaContribution),
      pensionGross: asNum(facts.pensionGross),
      pensionPlanCost: asNum(facts.pensionPlanCost),
      pensionPreviouslyRecovered: asNum(facts.pensionPreviouslyRecovered),
      pensionStartAge: asNum(facts.pensionStartAge),
      pensionMonthsPaid: asNum(facts.pensionMonthsPaid),
      pensionJoint: asBool(facts.pensionJoint),
      educationExpenses: asNum(facts.educationExpenses),
      aotcEligible: asBool(facts.aotcEligible),
      retirementContributionForSavers: asNum(facts.retirementContributionForSavers),
      dependentCareExpenses: asNum(facts.dependentCareExpenses),
      dependentCareCount: asNum(facts.dependentCareCount),
      householdSize: asNum(facts.householdSize),
      annualAptc: asNum(facts.annualAptc),
      federalTaxWithheld: asNum(facts.federalTaxWithheld),
      estimatedTaxPayments: asNum(facts.estimatedTaxPayments),
    },
    params,
  );

  // Build cascaded facts so downstream rules automatically see computed AGI, MAGI, and Schedule C figures.
  const cascadedFacts: StructuredRuleFacts = { ...facts };
  const cascadedOrigins = new Map<string, "extracted" | "user_input">(origins);
  if (taxEstimate.estimatedAgi !== null && cascadedFacts.agi === undefined) {
    cascadedFacts.agi = taxEstimate.estimatedAgi;
    cascadedOrigins.set("agi", "extracted");
  }
  if (taxEstimate.estimatedAgi !== null && cascadedFacts.magi === undefined) {
    cascadedFacts.magi = taxEstimate.estimatedAgi;
    cascadedOrigins.set("magi", "extracted");
  }
  if (taxEstimate.scheduleCSe && cascadedFacts.scheduleCExpenses === undefined) {
    cascadedFacts.scheduleCExpenses = taxEstimate.scheduleCSe.totalExpenses;
    cascadedOrigins.set("scheduleCExpenses", "extracted");
  }
  if (taxEstimate.scheduleCSe && cascadedFacts.hasNetLoss === undefined) {
    cascadedFacts.hasNetLoss = taxEstimate.scheduleCSe.netProfitOrLoss < 0;
    cascadedOrigins.set("hasNetLoss", "extracted");
  }

  const cascadeEdges: HouseholdCascadeEdge[] = [];
  if (taxEstimate.scheduleCSe) {
    cascadeEdges.push({
      from: "Schedule C & mileage",
      to: "AGI & SE tax",
      effect: `$${taxEstimate.scheduleCSe.netProfitOrLoss.toLocaleString("en-US")} net profit, $${taxEstimate.scheduleCSe.totalSeTax.toLocaleString("en-US")} SE tax, and -$${taxEstimate.scheduleCSe.halfSeDeduction.toLocaleString("en-US")} half-SE deduction.`,
    });
  }
  if (taxEstimate.pensionSimplified) {
    cascadeEdges.push({
      from: "1099-R Simplified Method",
      to: "Estimated AGI",
      effect: `$${taxEstimate.pensionSimplified.taxableAmount.toLocaleString("en-US")} taxable pension ($${taxEstimate.pensionSimplified.taxFreeThisYear.toLocaleString("en-US")} tax-free cost recovery).`,
    });
  }
  if (taxEstimate.aboveTheLineDeductions > 0) {
    cascadeEdges.push({
      from: "Above-the-line deductions",
      to: "Estimated AGI",
      effect: `-$${taxEstimate.aboveTheLineDeductions.toLocaleString("en-US")} (half SE tax, IRA, HSA) lowers AGI before credit phaseouts.`,
    });
  }
  if (taxEstimate.socialSecurity && taxEstimate.socialSecurity.taxableAmount > 0) {
    cascadeEdges.push({
      from: "Social Security benefits",
      to: "Estimated AGI",
      effect: `$${Math.round(taxEstimate.socialSecurity.taxableAmount).toLocaleString("en-US")} taxable (${taxEstimate.socialSecurity.tier}) added to AGI.`,
    });
  }
  if (taxEstimate.estimatedAgi !== null) {
    cascadeEdges.push({
      from: "Estimated AGI",
      to: "VITA scope, EITC, CTC, Sch. 1-A & ACA",
      effect: `$${taxEstimate.estimatedAgi.toLocaleString("en-US")} AGI cascades into scope ceilings, credit phaseouts, and FPL checks.`,
    });
  }
  if (taxEstimate.totalDeductions !== null) {
    cascadeEdges.push({
      from: "Standard & Schedule 1-A deductions",
      to: "Taxable income & income tax",
      effect: `$${taxEstimate.totalDeductions.toLocaleString("en-US")} subtracted from AGI (includes $${taxEstimate.schedule1a.total.toLocaleString("en-US")} Sch. 1-A).`,
    });
  }
  if (taxEstimate.capitalGains && taxEstimate.capitalGains.preferentialIncome > 0) {
    cascadeEdges.push({
      from: "Qualified dividends & LTCG",
      to: "Total income tax & NIIT",
      effect: `$${taxEstimate.capitalGains.preferentialTax.toLocaleString("en-US")} preferential tax + $${taxEstimate.capitalGains.niitTax.toLocaleString("en-US")} NIIT.`,
    });
  }
  if (taxEstimate.ctc && taxEstimate.ctc.estimatedTotalCredit > 0) {
    cascadeEdges.push({
      from: "Child Tax Credit & ODC",
      to: "Net federal tax / refund",
      effect: `$${(taxEstimate.ctc.nonrefundableApplied ?? 0).toLocaleString("en-US")} reduces tax; $${taxEstimate.ctc.estimatedActc.toLocaleString("en-US")} refundable ACTC.`,
    });
  }
  if (taxEstimate.education && (taxEstimate.education.aotcTotal > 0 || taxEstimate.education.llcTotal > 0)) {
    cascadeEdges.push({
      from: "Education credits (Form 8863)",
      to: "Net federal tax / refund",
      effect: `Recommends ${taxEstimate.education.recommended.toUpperCase()} (AOTC $${taxEstimate.education.aotcTotal.toLocaleString("en-US")} / LLC $${taxEstimate.education.llcTotal.toLocaleString("en-US")}).`,
    });
  }
  if (taxEstimate.saversCredit && taxEstimate.saversCredit.nonrefundableCredit > 0) {
    cascadeEdges.push({
      from: "Saver's Credit (Form 8880)",
      to: "Nonrefundable credits",
      effect: `$${taxEstimate.saversCredit.nonrefundableCredit.toLocaleString("en-US")} reduces tax (${Math.round(taxEstimate.saversCredit.rate * 100)}% tier).`,
    });
  }
  if (taxEstimate.cdcc && taxEstimate.cdcc.nonrefundableCredit > 0) {
    cascadeEdges.push({
      from: "Dependent care credit (Form 2441)",
      to: "Nonrefundable credits",
      effect: `$${taxEstimate.cdcc.nonrefundableCredit.toLocaleString("en-US")} reduces tax (${Math.round(taxEstimate.cdcc.rate * 100)}% tier).`,
    });
  }
  if (taxEstimate.eitc && (taxEstimate.eitc.estimatedCredit ?? 0) > 0) {
    cascadeEdges.push({
      from: "Earned Income Tax Credit",
      to: "Refundable total",
      effect: `$${(taxEstimate.eitc.estimatedCredit ?? 0).toLocaleString("en-US")} refundable credit added to net estimate.`,
    });
  }
  if (taxEstimate.acaReconciliation && taxEstimate.acaReconciliation.excessAptcRepayment > 0) {
    cascadeEdges.push({
      from: "ACA Form 8962 reconciliation",
      to: "Total tax before payments",
      effect: `$${taxEstimate.acaReconciliation.excessAptcRepayment.toLocaleString("en-US")} excess APTC added (${taxEstimate.acaReconciliation.percentOfFpl}% FPL).`,
    });
  }

  const ruleTraces = RULE_CATALOG.map((meta) =>
    evaluateNeurosymbolicRuleById(meta.id, taxYear, params, cascadedFacts, cascadedOrigins),
  );

  // Aggregate missing facts by how many rules they unlock.
  const unlockMap = new Map<string, Set<string>>();
  for (const trace of ruleTraces) {
    for (const mf of trace.missingFacts) {
      const normalized = mf.trim();
      const existing = unlockMap.get(normalized) ?? new Set<string>();
      existing.add(trace.ruleTitle);
      unlockMap.set(normalized, existing);
    }
  }
  const priorityMissingFacts = [...unlockMap.entries()]
    .map(([fact, rules]) => ({ fact, unlocksRules: [...rules] }))
    .sort((a, b) => b.unlocksRules.length - a.unlocksRules.length)
    .slice(0, 6);

  const verdictSummary = {
    passedCount: ruleTraces.filter((r) => r.verdictStatus === "determined_pass").length,
    failedCount: ruleTraces.filter((r) => r.verdictStatus === "determined_fail").length,
    conditionalCount: ruleTraces.filter((r) => r.verdictStatus === "conditional").length,
    needsFactsCount: ruleTraces.filter((r) => r.verdictStatus === "needs_facts").length,
  };

  return {
    taxYear,
    activeFacts: toFactEntries(facts, origins),
    taxEstimate,
    ruleTraces,
    cascadeEdges,
    priorityMissingFacts,
    verdictSummary,
  };
}
