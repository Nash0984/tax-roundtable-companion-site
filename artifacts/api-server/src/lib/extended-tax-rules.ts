/**
 * Extended deterministic statutory tax rule modules providing full parity with all standalone
 * calculators in artifacts/tax-roundtable/src/tools/:
 *  9. schedule_1a          - Full Schedule 1-A deductions (tips, overtime, car loan, senior)
 * 10. schedule_c_se        - Schedule C scope, split-year mileage & Schedule SE tax
 * 11. education_credits    - AOTC & LLC (Form 8863), 2026 work-SSN rule & phaseouts
 * 12. aca_ptc              - Form 1095-A / Form 8962 400% FPL cliff & IRA/HSA mitigation
 * 13. pension_1099r        - Form 1099-R Simplified Method (Tables 1, 2, pre-1996)
 * 14. filing_status        - Pub. 4012 Tab B / Pub. 501 Filing Status decision tree
 * 15. dependent_qualifier  - Pub. 4012 Tab C Qualifying Child / Qualifying Relative tests
 * 16. prwora_credits       - T.D. 10064 refundable vs nonrefundable credit matrix
 * 17. refund_deadlines     - IRC 6511 3-year refund claim & Pub. 4164 e-file window
 * 18. w4_withholding       - Form W-4 Step 3 credit withholding adjustment
 */

import type {
  FilingStatusCode,
  RuleCatalogEntry,
  RuleEvaluationTrace,
  RuleExceptionCheck,
  RuleId,
  RuleParameterUsed,
  RuleStep,
  RuleVerdictStatus,
  StructuredRuleFacts,
  TaxParameterInputRow,
} from "./neurosymbolic-rules";
import {
  computeEducationCredits,
  computePensionSimplifiedMethod,
  computeSchedule1ADeductions,
  computeScheduleCAndSeTax,
  findTaxParam,
} from "./tax-computation-engine";

export type ExtendedRuleId =
  | "schedule_1a"
  | "schedule_c_se"
  | "education_credits"
  | "aca_ptc"
  | "pension_1099r"
  | "filing_status"
  | "dependent_qualifier"
  | "prwora_credits"
  | "refund_deadlines"
  | "w4_withholding";

const fmtUsd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const IRS_BASE = "https://www.irs.gov";
const US_CODE_26 = "https://www.govinfo.gov/link/uscode/26";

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
  const s = v.toLowerCase();
  if (s === "single" || s === "mfj" || s === "qss" || s === "hoh" || s === "mfs") return s;
  return null;
}

function toParamRef(p: TaxParameterInputRow | undefined): RuleParameterUsed | null {
  if (!p) return null;
  return {
    parameterKey: p.parameterKey,
    label: p.label,
    taxYear: p.taxYear,
    valueText: p.valueText,
    valueNumeric: p.valueNumeric,
    effectiveFrom: p.effectiveFrom,
    authorityCitation: p.authorityCitation,
    authorityUrl: p.authorityUrl,
  };
}

function collectRefs(rows: (TaxParameterInputRow | undefined)[]): RuleParameterUsed[] {
  const seen = new Set<string>();
  const out: RuleParameterUsed[] = [];
  for (const r of rows) {
    const ref = toParamRef(r);
    if (ref && !seen.has(ref.parameterKey)) {
      seen.add(ref.parameterKey);
      out.push(ref);
    }
  }
  return out;
}

function collectCitations(
  refs: readonly RuleParameterUsed[],
  extra: { label: string; url: string }[] = [],
): { label: string; url: string }[] {
  const seen = new Set<string>();
  const out: { label: string; url: string }[] = [];
  for (const r of refs) {
    if (r.authorityUrl.startsWith("https://") && !seen.has(r.authorityUrl)) {
      seen.add(r.authorityUrl);
      out.push({ label: r.authorityCitation, url: r.authorityUrl });
    }
  }
  for (const e of extra) {
    if (e.url.startsWith("https://") && !seen.has(e.url)) {
      seen.add(e.url);
      out.push(e);
    }
  }
  return out;
}

function buildFactsUsed(
  facts: StructuredRuleFacts,
  keys: readonly string[],
  origins: Map<string, "extracted" | "user_input">,
): RuleEvaluationTrace["factsUsed"] {
  const out: RuleEvaluationTrace["factsUsed"] = [];
  for (const k of keys) {
    const v = facts[k];
    if (v === null || v === undefined || v === "") continue;
    out.push({
      key: k,
      label: k.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()),
      value: typeof v === "boolean" ? (v ? "Yes" : "No") : String(v),
      origin: origins.get(k) ?? "user_input",
    });
  }
  return out;
}

export const EXTENDED_RULE_CATALOG: RuleCatalogEntry[] = [
  {
    id: "schedule_1a",
    title: "Schedule 1-A deductions (tips, overtime, car loan & senior)",
    shortDescription: "Computes all four P.L. 119-21 Schedule 1-A deductions with MAGI phaseouts and MFS rules.",
    statuteSummary: "IRS Schedule 1-A; P.L. 119-21",
    calculatorTab: "obbba",
    calculatorLabel: "Open Schedule 1-A estimator",
    parameterKeys: ["schedule_1a_tips_max", "schedule_1a_overtime_max", "schedule_1a_car_loan_interest_max", "schedule_1a_senior_max"],
    fields: [
      { key: "filingStatus", label: "Filing status", type: "select", options: [{ value: "single", label: "Single" }, { value: "mfj", label: "Married Filing Jointly" }, { value: "hoh", label: "Head of Household" }, { value: "mfs", label: "Married Filing Separately" }] },
      { key: "agi", label: "Modified AGI (USD)", type: "number", placeholder: "e.g., 68000" },
      { key: "qualifiedTips", label: "Qualified tips (USD)", type: "number", placeholder: "e.g., 12000" },
      { key: "qualifiedOvertime", label: "Overtime premium pay (USD)", type: "number", placeholder: "e.g., 6000" },
      { key: "carLoanInterest", label: "U.S.-assembled car loan interest (USD)", type: "number", placeholder: "e.g., 2800" },
      { key: "age", label: "Primary filer age", type: "number", placeholder: "e.g., 67" },
    ],
    presets: [
      { id: "s1a-worker", label: "Tipped + overtime worker", facts: { filingStatus: "single", agi: 58000, qualifiedTips: 14000, qualifiedOvertime: 5000, carLoanInterest: 2400, age: 34 } },
      { id: "s1a-mfs", label: "MFS car loan only", facts: { filingStatus: "mfs", agi: 55000, qualifiedTips: 8000, qualifiedOvertime: 4000, carLoanInterest: 3000, age: 68 } },
    ],
  },
  {
    id: "schedule_c_se",
    title: "Schedule C scope, split-year mileage & SE tax",
    shortDescription: "Checks VITA Schedule C scope limits, split-year mileage deduction, and Form 1040 Schedule SE tax.",
    statuteSummary: "26 U.S.C. 1401; Pub. 4012 Tab D",
    calculatorTab: "gig",
    calculatorLabel: "Open Gig / Schedule C calculator",
    parameterKeys: ["mileage_business_first_half", "mileage_business_second_half", "vita_schedule_c_expense_limit"],
    fields: [
      { key: "filingStatus", label: "Filing status", type: "select", options: [{ value: "single", label: "Single" }, { value: "mfj", label: "Married Filing Jointly" }, { value: "hoh", label: "Head of Household" }] },
      { key: "scheduleCGrossReceipts", label: "Gross receipts (USD)", type: "number", placeholder: "e.g., 42000" },
      { key: "scheduleCFirstHalfMiles", label: "Business miles (Jan-Jun)", type: "number", placeholder: "e.g., 6000" },
      { key: "scheduleCSecondHalfMiles", label: "Business miles (Jul-Dec)", type: "number", placeholder: "e.g., 5500" },
      { key: "scheduleCOtherExpenses", label: "Other expenses (USD)", type: "number", placeholder: "e.g., 3200" },
      { key: "earnedIncome", label: "W-2 wages (USD, optional)", type: "number", placeholder: "e.g., 15000" },
    ],
    presets: [
      { id: "sc-gig-ok", label: "In-scope rideshare driver", facts: { filingStatus: "single", scheduleCGrossReceipts: 38000, scheduleCFirstHalfMiles: 5000, scheduleCSecondHalfMiles: 5000, scheduleCOtherExpenses: 2400, earnedIncome: 12000 } },
      { id: "sc-loss", label: "Out-of-scope net loss", facts: { filingStatus: "single", scheduleCGrossReceipts: 8000, scheduleCFirstHalfMiles: 7000, scheduleCSecondHalfMiles: 6000, scheduleCOtherExpenses: 3500 } },
    ],
  },
  {
    id: "education_credits",
    title: "Education credits (AOTC & LLC, Form 8863)",
    shortDescription: "Compares American Opportunity and Lifetime Learning credits with MAGI phaseout and 2026 SSN rules.",
    statuteSummary: "26 U.S.C. 25A; Form 8863",
    calculatorTab: "edu",
    calculatorLabel: "Open Education credits tool",
    parameterKeys: ["american_opportunity_credit_max", "american_opportunity_refundable_max", "lifetime_learning_credit_max"],
    fields: [
      { key: "filingStatus", label: "Filing status", type: "select", options: [{ value: "single", label: "Single" }, { value: "mfj", label: "Married Filing Jointly" }, { value: "hoh", label: "Head of Household" }, { value: "mfs", label: "Married Filing Separately" }] },
      { key: "magi", label: "Modified AGI (USD)", type: "number", placeholder: "e.g., 65000" },
      { key: "educationExpenses", label: "Qualified tuition & books (USD)", type: "number", placeholder: "e.g., 4000" },
      { key: "aotcEligible", label: "First 4 yrs, half-time degree, no drug felony", type: "boolean" },
      { key: "hasValidSsn", label: "Work-valid SSN (2026 rule)", type: "boolean" },
    ],
    presets: [
      { id: "edu-aotc", label: "Eligible undergrad (AOTC)", facts: { filingStatus: "single", magi: 52000, educationExpenses: 4000, aotcEligible: true, hasValidSsn: true } },
      { id: "edu-llc", label: "Grad student (LLC)", facts: { filingStatus: "single", magi: 70000, educationExpenses: 10000, aotcEligible: false, hasValidSsn: true } },
    ],
  },
  {
    id: "aca_ptc",
    title: "ACA Form 8962 400% FPL cliff & APTC payback",
    shortDescription: "Tests the 400% FPL cliff, uncapped APTC repayment risk, and IRA/HSA mitigation room.",
    statuteSummary: "26 U.S.C. 36B; Form 8962",
    calculatorTab: "aca",
    calculatorLabel: "Open ACA payback check",
    parameterKeys: ["ptc_income_limit_household_1", "ptc_income_limit_household_2", "ira_contribution_limit", "hsa_limit_self"],
    fields: [
      { key: "householdSize", label: "Household size", type: "number", placeholder: "e.g., 2" },
      { key: "magi", label: "Modified AGI (USD)", type: "number", placeholder: "e.g., 87000" },
      { key: "annualAptc", label: "Annual APTC received (1095-A)", type: "number", placeholder: "e.g., 6400" },
      { key: "age", label: "Primary filer age", type: "number", placeholder: "e.g., 52" },
    ],
    presets: [
      { id: "aca-over", label: "Just over 400% FPL cliff", facts: { householdSize: 2, magi: 87500, annualAptc: 6400, age: 52 } },
      { id: "aca-safe", label: "Under 400% FPL", facts: { householdSize: 2, magi: 68000, annualAptc: 5200, age: 40 } },
    ],
  },
  {
    id: "pension_1099r",
    title: "Form 1099-R Simplified Method (pension/annuity)",
    shortDescription: "Computes exact tax-free cost recovery and taxable pension amount under Pub. 575 Tables 1 and 2.",
    statuteSummary: "26 U.S.C. 72; Pub. 575",
    calculatorTab: "pension",
    calculatorLabel: "Open 1099-R Simplified Method",
    parameterKeys: [],
    fields: [
      { key: "pensionGross", label: "Gross distribution (Box 1)", type: "number", placeholder: "e.g., 24000" },
      { key: "pensionPlanCost", label: "Employee contributions (Box 9b)", type: "number", placeholder: "e.g., 31200" },
      { key: "pensionPreviouslyRecovered", label: "Recovered in prior years", type: "number", placeholder: "e.g., 2400" },
      { key: "pensionStartAge", label: "Age (or combined ages) at start", type: "number", placeholder: "e.g., 63" },
      { key: "pensionMonthsPaid", label: "Months paid this year (1-12)", type: "number", placeholder: "12" },
      { key: "pensionJoint", label: "Joint & survivor annuity (after 1997)", type: "boolean" },
    ],
    presets: [
      { id: "pen-single", label: "Single life pension", facts: { pensionGross: 24000, pensionPlanCost: 31200, pensionPreviouslyRecovered: 2400, pensionStartAge: 63, pensionMonthsPaid: 12, pensionJoint: false } },
      { id: "pen-joint", label: "Joint annuity (age 125)", facts: { pensionGross: 30000, pensionPlanCost: 46500, pensionPreviouslyRecovered: 0, pensionStartAge: 125, pensionMonthsPaid: 12, pensionJoint: true } },
    ],
  },
  {
    id: "filing_status",
    title: "Filing status decision tree (Tab B)",
    shortDescription: "Determines Single, MFJ, MFS, HoH, or QSS including considered-unmarried separation rules.",
    statuteSummary: "26 U.S.C. 2; Pub. 4012 Tab B",
    calculatorTab: "status",
    calculatorLabel: "Open Filing status tree",
    parameterKeys: [],
    fields: [
      { key: "marriedAtYearEnd", label: "Married on Dec 31", type: "boolean" },
      { key: "fileJointly", label: "Choosing to file jointly (if married)", type: "boolean" },
      { key: "mfsLivedApart", label: "Lived apart last 6 months (if MFS)", type: "boolean" },
      { key: "spouseDiedInPrior2Years", label: "Spouse died in prior 2 years", type: "boolean" },
      { key: "hasHohQualifyingPerson", label: "Has qualifying child/person", type: "boolean" },
      { key: "paidOverHalfHomeCost", label: "Paid over half cost of home", type: "boolean" },
    ],
    presets: [
      { id: "fs-hoh-sep", label: "Separated spouse (HoH)", facts: { marriedAtYearEnd: true, fileJointly: false, mfsLivedApart: true, hasHohQualifyingPerson: true, paidOverHalfHomeCost: true } },
      { id: "fs-qss", label: "Qualifying Surviving Spouse", facts: { marriedAtYearEnd: false, spouseDiedInPrior2Years: true, hasHohQualifyingPerson: true, paidOverHalfHomeCost: true } },
    ],
  },
  {
    id: "dependent_qualifier",
    title: "Dependent qualifier (QC & QR tests)",
    shortDescription: "Tests Qualifying Child and Qualifying Relative status using live DB gross income threshold.",
    statuteSummary: "26 U.S.C. 152; Pub. 4012 Tab C",
    calculatorTab: "dependent",
    calculatorLabel: "Open Dependent qualifier",
    parameterKeys: ["qualifying_relative_gross_income_limit"],
    fields: [
      { key: "isDependent", label: "Can filer be claimed as a dependent?", type: "boolean" },
      { key: "personCitizenOrResident", label: "U.S. citizen / resident / CA / MX", type: "boolean" },
      { key: "meetsChildRelationship", label: "Meets child relationship test", type: "boolean" },
      { key: "livedWithFilerOverHalfYear", label: "Lived with filer > 6 months", type: "boolean" },
      { key: "depGrossIncome", label: "Person's gross income (for QR test)", type: "number", placeholder: "e.g., 4200" },
      { key: "filerProvidedOverHalfSupport", label: "Filer paid > 50% total support", type: "boolean" },
    ],
    presets: [
      { id: "dep-qc", label: "Qualifying child", facts: { isDependent: false, personCitizenOrResident: true, meetsChildRelationship: true, livedWithFilerOverHalfYear: true, filerProvidedOverHalfSupport: true } },
      { id: "dep-qr", label: "Aging parent (QR test)", facts: { isDependent: false, personCitizenOrResident: true, meetsChildRelationship: false, livedWithFilerOverHalfYear: false, depGrossIncome: 3800, filerProvidedOverHalfSupport: true } },
    ],
  },
  {
    id: "prwora_credits",
    title: "PRWORA / T.D. 10064 refundable credit matrix",
    shortDescription: "Checks which credits reduce tax vs pay out refundable amounts under SSN and T.D. 10064 status rules.",
    statuteSummary: "T.D. 10064; 26 U.S.C. 24, 25A, 32",
    calculatorTab: "credits",
    calculatorLabel: "Open Refundable credits check",
    parameterKeys: [],
    fields: [
      { key: "filingStatus", label: "Filing status", type: "select", options: [{ value: "single", label: "Single / Unmarried" }, { value: "mfj", label: "Married Filing Jointly" }, { value: "mfs", label: "Married Filing Separately" }] },
      { key: "hasValidSsn", label: "Primary filer has work-valid SSN", type: "boolean" },
      { key: "spouseHasWorkSsn", label: "Spouse has work-valid SSN (if MFJ)", type: "boolean" },
      { key: "mfsLivedApart", label: "MFS lived apart 6+ mo w/ child", type: "boolean" },
    ],
    presets: [
      { id: "prw-mixed", label: "Mixed-status MFJ", facts: { filingStatus: "mfj", hasValidSsn: true, spouseHasWorkSsn: false } },
      { id: "prw-itin", label: "Single ITIN filer", facts: { filingStatus: "single", hasValidSsn: false } },
    ],
  },
  {
    id: "refund_deadlines",
    title: "3-year refund claim deadline & e-file window",
    shortDescription: "Checks IRC 6511 3-year refund statute date (April 15 or Oct 15 w/ extension) and Pub. 4164 e-file window.",
    statuteSummary: "26 U.S.C. 6511(b)(2)(A); Pub. 4164",
    calculatorTab: "deadlines",
    calculatorLabel: "Open Prior-year refund deadlines",
    parameterKeys: [],
    fields: [
      { key: "claimTaxYear", label: "Unfiled tax year to check", type: "number", placeholder: "e.g., 2023" },
      { key: "hadExtension", label: "Filed Form 4868 extension?", type: "boolean" },
    ],
    presets: [
      { id: "ref-open", label: "Open 3-year window", facts: { claimTaxYear: 2024, hadExtension: false } },
      { id: "ref-tight", label: "Closing window w/ extension", facts: { claimTaxYear: 2023, hadExtension: true } },
    ],
  },
  {
    id: "w4_withholding",
    title: "Form W-4 Step 3 credit withholding adjustment",
    shortDescription: "Computes annual Form W-4 Step 3 reduction using live DB CTC and ODC per-dependent values.",
    statuteSummary: "IRS Form W-4 Step 3",
    calculatorTab: "w4",
    calculatorLabel: "Open W-4 Step 3 calculator",
    parameterKeys: ["child_tax_credit_max", "credit_for_other_dependents_max"],
    fields: [
      { key: "filingStatus", label: "Filing status", type: "select", options: [{ value: "single", label: "Single / HoH" }, { value: "mfj", label: "Married Filing Jointly" }] },
      { key: "agi", label: "Estimated total income (USD)", type: "number", placeholder: "e.g., 75000" },
      { key: "qualifyingChildrenUnder17", label: "Qualifying children under 17", type: "number", placeholder: "2" },
      { key: "otherDependents", label: "Other dependents", type: "number", placeholder: "1" },
    ],
    presets: [
      { id: "w4-family", label: "MFJ 2 kids + 1 parent", facts: { filingStatus: "mfj", agi: 85000, qualifyingChildrenUnder17: 2, otherDependents: 1 } },
      { id: "w4-high", label: "Over $200k single cap", facts: { filingStatus: "single", agi: 215000, qualifyingChildrenUnder17: 1, otherDependents: 0 } },
    ],
  },
];

export function evaluateExtendedRuleById(
  ruleId: ExtendedRuleId,
  taxYear: number,
  params: readonly TaxParameterInputRow[],
  facts: StructuredRuleFacts,
  origins: Map<string, "extracted" | "user_input"> = new Map(),
): RuleEvaluationTrace {
  const catalog = EXTENDED_RULE_CATALOG.find((c) => c.id === ruleId)!;

  switch (ruleId) {
    case "schedule_1a": {
      const filingStatus = asFilingStatus(facts.filingStatus);
      const agi = asNum(facts.agi);
      const tips = asNum(facts.qualifiedTips) ?? 0;
      const overtime = asNum(facts.qualifiedOvertime) ?? 0;
      const carLoan = asNum(facts.carLoanInterest) ?? 0;
      const age = asNum(facts.age);
      const spouseAge = asNum(facts.spouseAge);
      const seniorCount =
        (age !== null && age >= 65 ? 1 : 0) +
        (filingStatus === "mfj" && spouseAge !== null && spouseAge >= 65 ? 1 : 0);

      const refs = collectRefs([
        findTaxParam(params, "schedule_1a_tips_max", taxYear),
        findTaxParam(params, "schedule_1a_overtime_max", taxYear),
        findTaxParam(params, "schedule_1a_car_loan_interest_max", taxYear),
        findTaxParam(params, "schedule_1a_senior_max", taxYear),
      ]);
      const url = `${IRS_BASE}/pub/irs-pdf/f1040s1a.pdf`;
      const missingFacts: string[] = [];
      if (!filingStatus) missingFacts.push("Filing status");
      if (agi === null) missingFacts.push("Modified AGI");

      let verdictStatus: RuleVerdictStatus = "needs_facts";
      let headline = "Schedule 1-A deductions check";
      let summary = "Provide filing status and MAGI to compute all four Schedule 1-A deductions.";
      const steps: RuleStep[] = [];
      const exceptionsChecked: RuleExceptionCheck[] = [];

      if (filingStatus && agi !== null) {
        const res = computeSchedule1ADeductions(
          { filingStatus, modifiedAgi: agi, tips, overtimePremium: overtime, carLoanInterest: carLoan, peopleAge65: seniorCount },
          params,
          taxYear,
        );
        verdictStatus = res.total > 0 ? "determined_pass" : "determined_fail";
        headline = `Total Schedule 1-A deductions: ${fmtUsd(res.total)}`;
        summary = `Tips ${fmtUsd(res.tips)}, overtime ${fmtUsd(res.overtime)}, car loan interest ${fmtUsd(res.carLoanInterest)}, seniors ${fmtUsd(res.seniors)}.`;
        steps.push(
          { id: "s1a-tips", label: "Qualified tips", ruleText: "Up to DB cap, phased out above $150k/$300k MAGI (MFJ required if married).", status: res.tips > 0 ? "pass" : "unknown", calculation: fmtUsd(res.tips), authorityCitation: res.citation, authorityUrl: url },
          { id: "s1a-ot", label: "Qualified overtime premium", ruleText: "Premium half-time portion only, MFJ required if married.", status: res.overtime > 0 ? "pass" : "unknown", calculation: fmtUsd(res.overtime), authorityCitation: res.citation, authorityUrl: url },
          { id: "s1a-car", label: "U.S.-assembled car loan interest", ruleText: "Allowed even on MFS; phases out above $100k/$200k MAGI.", status: res.carLoanInterest > 0 ? "pass" : "unknown", calculation: fmtUsd(res.carLoanInterest), authorityCitation: res.citation, authorityUrl: url },
          { id: "s1a-senior", label: "Age 65+ senior bonus", ruleText: "Stacks on standard deduction; phases out at 6% above $75k/$150k MAGI.", status: res.seniors > 0 ? "pass" : "unknown", calculation: fmtUsd(res.seniors), authorityCitation: res.citation, authorityUrl: url },
        );
        exceptionsChecked.push({
          id: "s1a-mfs",
          label: "MFS restriction",
          status: filingStatus === "mfs" ? "applies" : "not_applicable",
          detail: filingStatus === "mfs" ? "Tips, overtime, and senior bonus are $0 on MFS; car loan interest remains allowed." : "Not filing separately.",
          authorityCitation: res.citation,
        });
      }

      return {
        ruleId: ruleId as RuleId,
        ruleTitle: catalog.title,
        taxYear,
        verdictStatus,
        headline,
        summary,
        calculatorTab: catalog.calculatorTab,
        calculatorLabel: catalog.calculatorLabel,
        factsUsed: buildFactsUsed(facts, ["filingStatus", "agi", "qualifiedTips", "qualifiedOvertime", "carLoanInterest", "age"], origins),
        missingFacts,
        quickFollowUps: [],
        steps,
        exceptionsChecked,
        parametersUsed: refs,
        citations: collectCitations(refs, [{ label: "IRS Schedule 1-A", url }]),
      };
    }

    case "schedule_c_se": {
      const filingStatus = asFilingStatus(facts.filingStatus) ?? "single";
      const gross = asNum(facts.scheduleCGrossReceipts);
      const m1 = asNum(facts.scheduleCFirstHalfMiles) ?? 0;
      const m2 = asNum(facts.scheduleCSecondHalfMiles) ?? 0;
      const otherExp = asNum(facts.scheduleCOtherExpenses) ?? asNum(facts.scheduleCExpenses) ?? 0;
      const w2 = asNum(facts.earnedIncome) ?? 0;
      const refs = collectRefs([
        findTaxParam(params, "mileage_business_first_half", taxYear),
        findTaxParam(params, "mileage_business_second_half", taxYear),
        findTaxParam(params, "vita_schedule_c_expense_limit", taxYear),
      ]);
      const url = `${IRS_BASE}/pub/irs-pdf/p4012.pdf`;
      if (gross === null) {
        return {
          ruleId: ruleId as RuleId,
          ruleTitle: catalog.title,
          taxYear,
          verdictStatus: "needs_facts",
          headline: "Schedule C & self-employment tax check",
          summary: "Enter gross receipts (1099-NEC / 1099-K / cash) to compute net profit, VITA scope, and SE tax.",
          calculatorTab: catalog.calculatorTab,
          calculatorLabel: catalog.calculatorLabel,
          factsUsed: buildFactsUsed(facts, ["scheduleCGrossReceipts", "scheduleCFirstHalfMiles", "scheduleCSecondHalfMiles", "scheduleCOtherExpenses"], origins),
          missingFacts: ["Schedule C gross receipts"],
          quickFollowUps: [],
          steps: [],
          exceptionsChecked: [],
          parametersUsed: refs,
          citations: collectCitations(refs, [{ label: "IRS Pub. 4012 Tab D", url }]),
        };
      }
      const res = computeScheduleCAndSeTax({ filingStatus, grossReceipts: gross, firstHalfMiles: m1, secondHalfMiles: m2, otherExpenses: otherExp, w2Wages: w2 }, params, taxYear);
      return {
        ruleId: ruleId as RuleId,
        ruleTitle: catalog.title,
        taxYear,
        verdictStatus: res.inScope ? "determined_pass" : "determined_fail",
        headline: res.inScope
          ? `In scope: ${fmtUsd(res.netProfitOrLoss)} net profit | ${fmtUsd(res.totalSeTax)} SE tax`
          : `Out of VITA scope (${fmtUsd(res.netProfitOrLoss)} net profit)`,
        summary: `Mileage deduction ${fmtUsd(res.totalMileageDeduction)}, total expenses ${fmtUsd(res.totalExpenses)}, half-SE deduction ${fmtUsd(res.halfSeDeduction)}.`,
        calculatorTab: catalog.calculatorTab,
        calculatorLabel: catalog.calculatorLabel,
        factsUsed: buildFactsUsed(facts, ["filingStatus", "scheduleCGrossReceipts", "scheduleCFirstHalfMiles", "scheduleCSecondHalfMiles", "scheduleCOtherExpenses", "earnedIncome"], origins),
        missingFacts: [],
        quickFollowUps: [],
        steps: [
          { id: "sc-profit", label: "Net profit / loss", ruleText: "Gross receipts minus mileage and other business expenses.", status: res.netProfitOrLoss >= 0 ? "pass" : "fail", calculation: fmtUsd(res.netProfitOrLoss), authorityCitation: res.citation, authorityUrl: url },
          { id: "sc-se", label: "Schedule SE tax", ruleText: "92.35% of net profit >= $400 taxed at 12.4% OASDI (capped) + 2.9% Medicare + 0.9% add-on.", status: "pass", calculation: fmtUsd(res.totalSeTax), authorityCitation: res.citation, authorityUrl: `${US_CODE_26}/1401` },
          { id: "sc-half", label: "Above-the-line 1/2 SE deduction", ruleText: "Half of OASDI + Medicare portion reduces AGI on Schedule 1.", status: "pass", calculation: fmtUsd(res.halfSeDeduction), authorityCitation: "26 U.S.C. 164(f)", authorityUrl: `${US_CODE_26}/164` },
        ],
        exceptionsChecked: [],
        parametersUsed: refs,
        citations: collectCitations(refs, [{ label: "26 U.S.C. 1401", url: `${US_CODE_26}/1401` }]),
      };
    }

    case "education_credits": {
      const filingStatus = asFilingStatus(facts.filingStatus);
      const magi = asNum(facts.magi) ?? asNum(facts.agi);
      const expenses = asNum(facts.educationExpenses);
      const aotcEligible = asBool(facts.aotcEligible) ?? true;
      const hasWorkSsn = asBool(facts.hasValidSsn) ?? true;
      const refs = collectRefs([
        findTaxParam(params, "american_opportunity_credit_max", taxYear),
        findTaxParam(params, "american_opportunity_refundable_max", taxYear),
        findTaxParam(params, "lifetime_learning_credit_max", taxYear),
      ]);
      const url = `${IRS_BASE}/publications/p970`;
      const missingFacts: string[] = [];
      if (!filingStatus) missingFacts.push("Filing status");
      if (magi === null) missingFacts.push("Modified AGI");
      if (expenses === null) missingFacts.push("Qualified tuition and book expenses");

      if (!filingStatus || magi === null || expenses === null) {
        return {
          ruleId: ruleId as RuleId,
          ruleTitle: catalog.title,
          taxYear,
          verdictStatus: "needs_facts",
          headline: "Education credits check (Form 8863)",
          summary: "Provide filing status, MAGI, and qualified expenses to compare AOTC vs LLC.",
          calculatorTab: catalog.calculatorTab,
          calculatorLabel: catalog.calculatorLabel,
          factsUsed: buildFactsUsed(facts, ["filingStatus", "magi", "educationExpenses", "aotcEligible", "hasValidSsn"], origins),
          missingFacts,
          quickFollowUps: [],
          steps: [],
          exceptionsChecked: [],
          parametersUsed: refs,
          citations: collectCitations(refs, [{ label: "IRS Pub. 970", url }]),
        };
      }
      const res = computeEducationCredits({ filingStatus, magi, qualifiedExpenses: expenses, aotcEligible, hasWorkValidSsn: hasWorkSsn }, params, taxYear);
      const best = res.recommended === "aotc" ? res.aotcTotal : res.recommended === "llc" ? res.llcTotal : 0;
      return {
        ruleId: ruleId as RuleId,
        ruleTitle: catalog.title,
        taxYear,
        verdictStatus: res.mfsBlocked || !hasWorkSsn || best === 0 ? "determined_fail" : "determined_pass",
        headline: res.mfsBlocked
          ? "Blocked: MFS cannot claim AOTC or LLC"
          : !hasWorkSsn
            ? "Blocked: 2026 rule requires work-valid SSN"
            : `Recommended: ${res.recommended.toUpperCase()} (${fmtUsd(best)})`,
        summary: `AOTC ${fmtUsd(res.aotcTotal)} (${fmtUsd(res.aotcRefundable)} refundable) | LLC ${fmtUsd(res.llcTotal)} (nonrefundable) | Phaseout factor ${Math.round(res.phaseoutFactor * 100)}%.`,
        calculatorTab: catalog.calculatorTab,
        calculatorLabel: catalog.calculatorLabel,
        factsUsed: buildFactsUsed(facts, ["filingStatus", "magi", "educationExpenses", "aotcEligible", "hasValidSsn"], origins),
        missingFacts: [],
        quickFollowUps: [],
        steps: [
          { id: "edu-aotc", label: "American Opportunity Credit (AOTC)", ruleText: "100% first $2,000 + 25% next $2,000 (up to 40% refundable, max $1,000).", status: res.aotcTotal > 0 ? "pass" : "fail", calculation: fmtUsd(res.aotcTotal), authorityCitation: res.citation, authorityUrl: url },
          { id: "edu-llc", label: "Lifetime Learning Credit (LLC)", ruleText: "20% of up to $10,000 expenses, nonrefundable.", status: res.llcTotal > 0 ? "pass" : "fail", calculation: fmtUsd(res.llcTotal), authorityCitation: res.citation, authorityUrl: url },
        ],
        exceptionsChecked: [
          { id: "edu-mfs", label: "Married Filing Separately bar", status: res.mfsBlocked ? "applies" : "not_applicable", detail: "IRC 25A(g)(6) bars AOTC and LLC on MFS returns.", authorityCitation: "26 U.S.C. 25A(g)(6)" },
        ],
        parametersUsed: refs,
        citations: collectCitations(refs, [{ label: "IRS Pub. 970", url }]),
      };
    }

    case "aca_ptc": {
      const hs = asNum(facts.householdSize);
      const magi = asNum(facts.magi) ?? asNum(facts.agi);
      const aptc = asNum(facts.annualAptc) ?? 0;
      const age = asNum(facts.age) ?? 40;
      const refs = collectRefs([
        findTaxParam(params, "ptc_income_limit_household_1", taxYear),
        findTaxParam(params, "ptc_income_limit_household_2", taxYear),
        findTaxParam(params, "ira_contribution_limit", taxYear),
        findTaxParam(params, "hsa_limit_self", taxYear),
      ]);
      const url = `${IRS_BASE}/pub/irs-pdf/i8962.pdf`;
      if (hs === null || magi === null) {
        return {
          ruleId: ruleId as RuleId,
          ruleTitle: catalog.title,
          taxYear,
          verdictStatus: "needs_facts",
          headline: "ACA Form 8962 400% FPL cliff check",
          summary: "Supply household size and MAGI to test the 400% FPL cliff and IRA/HSA mitigation.",
          calculatorTab: catalog.calculatorTab,
          calculatorLabel: catalog.calculatorLabel,
          factsUsed: buildFactsUsed(facts, ["householdSize", "magi", "annualAptc", "age"], origins),
          missingFacts: [
            ...(hs === null ? ["Household size"] : []),
            ...(magi === null ? ["Modified AGI"] : []),
          ],
          quickFollowUps: [],
          steps: [],
          exceptionsChecked: [],
          parametersUsed: refs,
          citations: collectCitations(refs, [{ label: "Form 8962 Instructions", url }]),
        };
      }
      const f1 = findTaxParam(params, "ptc_income_limit_household_1", taxYear)?.valueNumeric ?? 62600;
      const f2 = findTaxParam(params, "ptc_income_limit_household_2", taxYear)?.valueNumeric ?? 84600;
      const f3 = findTaxParam(params, "ptc_income_limit_household_3", taxYear)?.valueNumeric ?? 106600;
      const f4 = findTaxParam(params, "ptc_income_limit_household_4", taxYear)?.valueNumeric ?? 128600;
      const c = Math.max(1, Math.min(10, Math.floor(hs)));
      const cliff = c <= 4 ? [f1, f2, f3, f4][c - 1]! : f4 + (c - 4) * (f4 - f3);
      const over = magi > cliff;
      const overAmt = over ? magi - cliff : 0;
      const pct = Math.round((magi / (cliff / 4)) * 1000) / 10;
      const iraMax = age >= 50
        ? findTaxParam(params, "ira_contribution_limit_50", taxYear)?.valueNumeric ?? 8600
        : findTaxParam(params, "ira_contribution_limit", taxYear)?.valueNumeric ?? 7500;
      return {
        ruleId: ruleId as RuleId,
        ruleTitle: catalog.title,
        taxYear,
        verdictStatus: over ? "determined_fail" : "determined_pass",
        headline: over
          ? `Over 400% FPL cliff by ${fmtUsd(overAmt)} (${fmtUsd(aptc)} APTC at risk)`
          : `Under 400% FPL (${pct}% FPL)`,
        summary: over
          ? `Traditional IRA deduction limit (${fmtUsd(iraMax)}) ${overAmt <= iraMax ? "can" : "alone cannot"} pull MAGI back under ${fmtUsd(cliff)}.`
          : `Household MAGI stays below the 400% FPL threshold (${fmtUsd(cliff)}).`,
        calculatorTab: catalog.calculatorTab,
        calculatorLabel: catalog.calculatorLabel,
        factsUsed: buildFactsUsed(facts, ["householdSize", "magi", "annualAptc", "age"], origins),
        missingFacts: [],
        quickFollowUps: [],
        steps: [
          { id: "aca-cliff", label: "400% FPL threshold", ruleText: `DB threshold for household of ${c}: ${fmtUsd(cliff)}.`, status: over ? "fail" : "pass", calculation: `${pct}% FPL`, authorityCitation: "26 U.S.C. 36B; Form 8962", authorityUrl: url },
          { id: "aca-ira", label: "IRA mitigation room", ruleText: `Max traditional IRA contribution (age ${age}).`, status: over && overAmt <= iraMax ? "pass" : "unknown", calculation: fmtUsd(iraMax), authorityCitation: "26 U.S.C. 219", authorityUrl: `${US_CODE_26}/219` },
        ],
        exceptionsChecked: [],
        parametersUsed: refs,
        citations: collectCitations(refs, [{ label: "Form 8962 Instructions", url }]),
      };
    }

    case "pension_1099r": {
      const gross = asNum(facts.pensionGross);
      const cost = asNum(facts.pensionPlanCost);
      const startAge = asNum(facts.pensionStartAge);
      const url = `${IRS_BASE}/publications/p575`;
      if (gross === null || cost === null || startAge === null) {
        return {
          ruleId: ruleId as RuleId,
          ruleTitle: catalog.title,
          taxYear,
          verdictStatus: "needs_facts",
          headline: "Form 1099-R Simplified Method check",
          summary: "Enter gross distribution (Box 1), employee cost (Box 9b), and age at annuity start.",
          calculatorTab: catalog.calculatorTab,
          calculatorLabel: catalog.calculatorLabel,
          factsUsed: buildFactsUsed(facts, ["pensionGross", "pensionPlanCost", "pensionPreviouslyRecovered", "pensionStartAge", "pensionMonthsPaid"], origins),
          missingFacts: [
            ...(gross === null ? ["Box 1 gross distribution"] : []),
            ...(cost === null ? ["Box 9b employee contributions"] : []),
            ...(startAge === null ? ["Age (or combined ages) at annuity start"] : []),
          ],
          quickFollowUps: [],
          steps: [],
          exceptionsChecked: [],
          parametersUsed: [],
          citations: [{ label: "IRS Pub. 575", url }],
        };
      }
      const res = computePensionSimplifiedMethod({
        startPeriod: "after-1997",
        planType: asBool(facts.pensionJoint) ? "joint" : "single",
        ageAtStart: startAge,
        grossDistribution: gross,
        planCost: cost,
        previouslyRecovered: asNum(facts.pensionPreviouslyRecovered) ?? 0,
        monthsPaid: asNum(facts.pensionMonthsPaid) ?? 12,
      });
      return {
        ruleId: ruleId as RuleId,
        ruleTitle: catalog.title,
        taxYear,
        verdictStatus: "determined_pass",
        headline: `Taxable pension: ${fmtUsd(res.taxableAmount)} (${fmtUsd(res.taxFreeThisYear)} tax-free)`,
        summary: `Uses ${res.tableUsed} (${res.expectedPayments} expected payments, $${res.monthlyTaxFree.toFixed(2)}/mo recovery).`,
        calculatorTab: catalog.calculatorTab,
        calculatorLabel: catalog.calculatorLabel,
        factsUsed: buildFactsUsed(facts, ["pensionGross", "pensionPlanCost", "pensionPreviouslyRecovered", "pensionStartAge", "pensionMonthsPaid", "pensionJoint"], origins),
        missingFacts: [],
        quickFollowUps: [],
        steps: [
          { id: "pen-table", label: "Expected monthly payments", ruleText: `Pub. 575 ${res.tableUsed} lookup for age ${startAge}.`, status: "pass", calculation: `${res.expectedPayments} payments`, authorityCitation: res.citation, authorityUrl: url },
          { id: "pen-taxable", label: "Taxable pension portion", ruleText: "Gross distribution minus tax-free basis recovered this year.", status: "pass", calculation: fmtUsd(res.taxableAmount), authorityCitation: res.citation, authorityUrl: url },
        ],
        exceptionsChecked: [],
        parametersUsed: [],
        citations: [{ label: "IRS Pub. 575", url }],
      };
    }

    case "filing_status": {
      const married = asBool(facts.marriedAtYearEnd);
      const url = `${IRS_BASE}/publications/p501`;
      if (married === null) {
        return {
          ruleId: ruleId as RuleId,
          ruleTitle: catalog.title,
          taxYear,
          verdictStatus: "needs_facts",
          headline: "Filing status decision tree (Pub. 4012 Tab B)",
          summary: "Indicate whether the taxpayer was married on December 31.",
          calculatorTab: catalog.calculatorTab,
          calculatorLabel: catalog.calculatorLabel,
          factsUsed: buildFactsUsed(facts, ["marriedAtYearEnd", "fileJointly", "mfsLivedApart", "hasHohQualifyingPerson", "paidOverHalfHomeCost"], origins),
          missingFacts: ["Marital status on December 31"],
          quickFollowUps: [],
          steps: [],
          exceptionsChecked: [],
          parametersUsed: [],
          citations: [{ label: "IRS Pub. 501", url }],
        };
      }
      const joint = asBool(facts.fileJointly);
      const apart = asBool(facts.mfsLivedApart);
      const died = asBool(facts.spouseDiedInPrior2Years);
      const qp = asBool(facts.hasHohQualifyingPerson);
      const home = asBool(facts.paidOverHalfHomeCost);
      let status = "Single";
      let reason = "Unmarried at year-end without QSS or HoH qualifying criteria.";
      if (married) {
        if (joint) {
          status = "Married Filing Jointly";
          reason = "Married on Dec 31 and choosing to file jointly.";
        } else if (apart && qp && home) {
          status = "Head of Household (considered unmarried)";
          reason = "Lived apart last 6 months, paid over half home cost for a qualifying child.";
        } else {
          status = "Married Filing Separately";
          reason = "Married filing separately without considered-unmarried exception.";
        }
      } else if (died && qp && home) {
        status = "Qualifying Surviving Spouse";
        reason = "Spouse died in prior 2 years with qualifying child and paid >50% home cost.";
      } else if (qp && home) {
        status = "Head of Household";
        reason = "Unmarried with qualifying person and paid >50% home cost.";
      }
      return {
        ruleId: ruleId as RuleId,
        ruleTitle: catalog.title,
        taxYear,
        verdictStatus: "determined_pass",
        headline: `Filing status: ${status}`,
        summary: reason,
        calculatorTab: catalog.calculatorTab,
        calculatorLabel: catalog.calculatorLabel,
        factsUsed: buildFactsUsed(facts, ["marriedAtYearEnd", "fileJointly", "mfsLivedApart", "spouseDiedInPrior2Years", "hasHohQualifyingPerson", "paidOverHalfHomeCost"], origins),
        missingFacts: [],
        quickFollowUps: [],
        steps: [{ id: "fs-res", label: status, ruleText: reason, status: "pass", authorityCitation: "26 U.S.C. 2; Pub. 4012 Tab B", authorityUrl: url }],
        exceptionsChecked: [],
        parametersUsed: [],
        citations: [{ label: "IRS Pub. 501", url }],
      };
    }

    case "dependent_qualifier": {
      const qrParam = findTaxParam(params, "qualifying_relative_gross_income_limit", taxYear);
      const qrLimit = qrParam?.valueNumeric ?? 5200;
      const refs = collectRefs([qrParam]);
      const url = `${IRS_BASE}/publications/p501`;
      const filerDep = asBool(facts.isDependent);
      const citizen = asBool(facts.personCitizenOrResident);
      const childRel = asBool(facts.meetsChildRelationship);
      const lived = asBool(facts.livedWithFilerOverHalfYear);
      const grossInc = asNum(facts.depGrossIncome);
      const support = asBool(facts.filerProvidedOverHalfSupport);

      if (filerDep === true) {
        return { ruleId: ruleId as RuleId, ruleTitle: catalog.title, taxYear, verdictStatus: "determined_fail", headline: "Cannot claim dependents", summary: "A taxpayer who can be claimed as a dependent cannot claim any dependents.", calculatorTab: catalog.calculatorTab, calculatorLabel: catalog.calculatorLabel, factsUsed: buildFactsUsed(facts, ["isDependent"], origins), missingFacts: [], quickFollowUps: [], steps: [], exceptionsChecked: [], parametersUsed: refs, citations: collectCitations(refs, [{ label: "IRS Pub. 501", url }]) };
      }
      if (citizen === false) {
        return { ruleId: ruleId as RuleId, ruleTitle: catalog.title, taxYear, verdictStatus: "determined_fail", headline: "Not a dependent (citizenship/residency)", summary: "Must be a U.S. citizen, resident alien, national, or resident of Canada or Mexico.", calculatorTab: catalog.calculatorTab, calculatorLabel: catalog.calculatorLabel, factsUsed: buildFactsUsed(facts, ["personCitizenOrResident"], origins), missingFacts: [], quickFollowUps: [], steps: [], exceptionsChecked: [], parametersUsed: refs, citations: collectCitations(refs, [{ label: "IRS Pub. 501", url }]) };
      }
      if (childRel && lived) {
        return { ruleId: ruleId as RuleId, ruleTitle: catalog.title, taxYear, verdictStatus: "determined_pass", headline: "Qualifying Child tests appear met", summary: "Confirm age test (<19, <24 student, or disabled) and tie-breaker rules if multiple people could claim.", calculatorTab: catalog.calculatorTab, calculatorLabel: catalog.calculatorLabel, factsUsed: buildFactsUsed(facts, ["meetsChildRelationship", "livedWithFilerOverHalfYear", "personCitizenOrResident"], origins), missingFacts: [], quickFollowUps: [], steps: [{ id: "dep-qc", label: "Qualifying child pathway", ruleText: "Relationship and 6-month residency satisfied.", status: "pass", authorityCitation: "26 U.S.C. 152(c); Pub. 4012 Tab C", authorityUrl: url }], exceptionsChecked: [], parametersUsed: refs, citations: collectCitations(refs, [{ label: "IRS Pub. 501", url }]) };
      }
      if (grossInc !== null && support !== null) {
        const passes = grossInc < qrLimit && support;
        return {
          ruleId: ruleId as RuleId,
          ruleTitle: catalog.title,
          taxYear,
          verdictStatus: passes ? "determined_pass" : "determined_fail",
          headline: passes ? "Qualifying Relative tests met (ODC eligible)" : "Not a qualifying relative",
          summary: passes ? `Gross income (${fmtUsd(grossInc)}) is strictly under ${fmtUsd(qrLimit)} and support >50%.` : `Gross income must be strictly under ${fmtUsd(qrLimit)} and filer must provide >50% support (or Form 2120).`,
          calculatorTab: catalog.calculatorTab,
          calculatorLabel: catalog.calculatorLabel,
          factsUsed: buildFactsUsed(facts, ["depGrossIncome", "filerProvidedOverHalfSupport", "personCitizenOrResident"], origins),
          missingFacts: [],
          quickFollowUps: [],
          steps: [{ id: "dep-qr", label: "Gross income test", ruleText: `Must be strictly less than ${fmtUsd(qrLimit)}.`, status: grossInc < qrLimit ? "pass" : "fail", calculation: fmtUsd(grossInc), authorityCitation: "26 U.S.C. 152(d)", authorityUrl: `${US_CODE_26}/152` }],
          exceptionsChecked: [],
          parametersUsed: refs,
          citations: collectCitations(refs, [{ label: "IRS Pub. 501", url }]),
        };
      }
      return { ruleId: ruleId as RuleId, ruleTitle: catalog.title, taxYear, verdictStatus: "needs_facts", headline: "Dependent qualifier (Pub. 4012 Tab C)", summary: `Supply child relationship/residency or gross income (vs ${fmtUsd(qrLimit)} QR cap) and support answers.`, calculatorTab: catalog.calculatorTab, calculatorLabel: catalog.calculatorLabel, factsUsed: buildFactsUsed(facts, ["isDependent", "personCitizenOrResident", "depGrossIncome"], origins), missingFacts: ["Citizenship/residency test", "Relationship/residency OR gross income & support"], quickFollowUps: [], steps: [], exceptionsChecked: [], parametersUsed: refs, citations: collectCitations(refs, [{ label: "IRS Pub. 501", url }]) };
    }

    case "prwora_credits": {
      const filingStatus = asFilingStatus(facts.filingStatus) ?? "single";
      const ssn = asBool(facts.hasValidSsn);
      const spouseSsn = asBool(facts.spouseHasWorkSsn) ?? ssn;
      const apart = asBool(facts.mfsLivedApart) ?? false;
      const url = `${IRS_BASE}/credits-deductions/individuals/earned-income-tax-credit-eitc`;
      if (ssn === null) {
        return { ruleId: ruleId as RuleId, ruleTitle: catalog.title, taxYear, verdictStatus: "needs_facts", headline: "PRWORA / T.D. 10064 credit matrix", summary: "Indicate whether primary filer (and spouse on MFJ) holds a work-valid SSN.", calculatorTab: catalog.calculatorTab, calculatorLabel: catalog.calculatorLabel, factsUsed: buildFactsUsed(facts, ["filingStatus", "hasValidSsn"], origins), missingFacts: ["Work-valid SSN status"], quickFollowUps: [], steps: [], exceptionsChecked: [], parametersUsed: [], citations: [{ label: "IRS EITC / SSN rules", url }] };
      }
      const isJoint = filingStatus === "mfj";
      const everyoneSsn = isJoint ? ssn && Boolean(spouseSsn) : ssn;
      const someoneSsn = isJoint ? ssn || Boolean(spouseSsn) : ssn;
      const isMfs = filingStatus === "mfs";
      const steps: RuleStep[] = [
        { id: "prw-ctc", label: "Child Tax Credit (Sch. 8812)", ruleText: someoneSsn ? "Eligible against tax if child also has work-valid SSN; verify T.D. 10064 status for refundable ACTC." : "Blocked: at least one spouse/filer needs a work-valid SSN.", status: someoneSsn ? "pass" : "fail", authorityCitation: "26 U.S.C. 24(h)(7); T.D. 10064", authorityUrl: `${US_CODE_26}/24` },
        { id: "prw-eitc", label: "Earned Income Tax Credit", ruleText: !everyoneSsn ? "Blocked: all filers need work-valid SSNs." : isMfs && !apart ? "Blocked on MFS unless 6-month separation exception applies." : "Meets SSN/filing-status gate.", status: everyoneSsn && (!isMfs || apart) ? "pass" : "fail", authorityCitation: "26 U.S.C. 32(m), 32(d)", authorityUrl: `${US_CODE_26}/32` },
        { id: "prw-aotc", label: "AOTC & LLC (Form 8863)", ruleText: isMfs ? "Blocked on MFS." : someoneSsn ? "Meets filer SSN gate (dependent student also needs work-valid SSN)." : "Blocked: needs work-valid SSN.", status: !isMfs && someoneSsn ? "pass" : "fail", authorityCitation: "26 U.S.C. 25A(g)(1)", authorityUrl: `${US_CODE_26}/25A` },
        { id: "prw-odc", label: "Credit for Other Dependents (ODC)", ruleText: "Allowed with ITIN for filer and dependent (nonrefundable).", status: "pass", authorityCitation: "26 U.S.C. 24(h)(4)", authorityUrl: `${US_CODE_26}/24` },
      ];
      return {
        ruleId: ruleId as RuleId,
        ruleTitle: catalog.title,
        taxYear,
        verdictStatus: everyoneSsn && !isMfs ? "determined_pass" : "conditional",
        headline: everyoneSsn ? "Work-SSN credit gates satisfied" : someoneSsn ? "Mixed-status: CTC/AOTC allowed; EITC blocked" : "No work-valid SSN: ODC / Adoption remain open",
        summary: "Verify immigration/citizenship status separately on Form 13614-C for refundable portions under T.D. 10064.",
        calculatorTab: catalog.calculatorTab,
        calculatorLabel: catalog.calculatorLabel,
        factsUsed: buildFactsUsed(facts, ["filingStatus", "hasValidSsn", "spouseHasWorkSsn", "mfsLivedApart"], origins),
        missingFacts: [],
        quickFollowUps: [],
        steps,
        exceptionsChecked: [],
        parametersUsed: [],
        citations: [{ label: "IRS EITC / T.D. 10064", url }],
      };
    }

    case "refund_deadlines": {
      const claimYr = asNum(facts.claimTaxYear) ?? taxYear - 2;
      const ext = asBool(facts.hadExtension) ?? false;
      const lastDay = `${claimYr + 4}-${ext ? "10" : "04"}-15`;
      const todayIso = new Date().toISOString().slice(0, 10);
      const daysLeft = Math.round((Date.parse(`${lastDay}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) / 86_400_000);
      const isOpen = daysLeft >= 0;
      const canEfile = claimYr >= taxYear - 2 && claimYr <= taxYear;
      const url = `${US_CODE_26}/6511`;
      return {
        ruleId: ruleId as RuleId,
        ruleTitle: catalog.title,
        taxYear,
        verdictStatus: isOpen ? "determined_pass" : "determined_fail",
        headline: isOpen
          ? `TY ${claimYr} refund window OPEN until ${lastDay} (${daysLeft} days left)`
          : `TY ${claimYr} refund window CLOSED on ${lastDay}`,
        summary: `${canEfile ? "Eligible for IRS e-file (current or prior 2 tax years)." : "Paper filing by certified mail required (outside Pub. 4164 e-file window)."}`,
        calculatorTab: catalog.calculatorTab,
        calculatorLabel: catalog.calculatorLabel,
        factsUsed: buildFactsUsed(facts, ["claimTaxYear", "hadExtension"], origins),
        missingFacts: [],
        quickFollowUps: [],
        steps: [
          { id: "ref-stat", label: "3-year claim deadline", ruleText: `IRC 6511(b)(2)(A) cutoff for TY ${claimYr}${ext ? " (with extension)" : ""}.`, status: isOpen ? "pass" : "fail", calculation: lastDay, authorityCitation: "26 U.S.C. 6511(b)(2)(A)", authorityUrl: url },
          { id: "ref-ef", label: "E-file availability", ruleText: "IRS Pub. 4164 accepts current + prior 2 tax years.", status: canEfile ? "pass" : "unknown", calculation: canEfile ? "E-file" : "Paper only", authorityCitation: "IRS Pub. 4164", authorityUrl: `${IRS_BASE}/pub/irs-pdf/p4164.pdf` },
        ],
        exceptionsChecked: [],
        parametersUsed: [],
        citations: [{ label: "26 U.S.C. 6511", url }],
      };
    }

    case "w4_withholding": {
      const filingStatus = asFilingStatus(facts.filingStatus) ?? "single";
      const totalInc = asNum(facts.agi) ?? asNum(facts.earnedIncome) ?? 0;
      const kids = asNum(facts.qualifyingChildrenUnder17) ?? asNum(facts.qualifyingChildren) ?? 0;
      const others = asNum(facts.otherDependents) ?? 0;
      const ctcParam = findTaxParam(params, "child_tax_credit_max", taxYear);
      const odcParam = findTaxParam(params, "credit_for_other_dependents_max", taxYear);
      const ctcPer = ctcParam?.valueNumeric ?? 2200;
      const odcPer = odcParam?.valueNumeric ?? 500;
      const cap = filingStatus === "mfj" ? 400000 : 200000;
      const over = totalInc > cap;
      const total = over ? 0 : kids * ctcPer + others * odcPer;
      const refs = collectRefs([ctcParam, odcParam]);
      const url = `${IRS_BASE}/pub/irs-pdf/fw4.pdf`;
      return {
        ruleId: ruleId as RuleId,
        ruleTitle: catalog.title,
        taxYear,
        verdictStatus: over ? "conditional" : "determined_pass",
        headline: over ? `W-4 Step 3: $0 (over ${fmtUsd(cap)} threshold)` : `W-4 Step 3 total: ${fmtUsd(total)}`,
        summary: over ? "Use the IRS Tax Withholding Estimator because income exceeds Step 3 automatic cap." : `${kids} child(ren) x ${fmtUsd(ctcPer)} + ${others} other dependent(s) x ${fmtUsd(odcPer)}.`,
        calculatorTab: catalog.calculatorTab,
        calculatorLabel: catalog.calculatorLabel,
        factsUsed: buildFactsUsed(facts, ["filingStatus", "agi", "qualifyingChildrenUnder17", "otherDependents"], origins),
        missingFacts: [],
        quickFollowUps: [],
        steps: [
          { id: "w4-tot", label: "Form W-4 Step 3", ruleText: `Income cap ${fmtUsd(cap)}.`, status: over ? "fail" : "pass", calculation: fmtUsd(total), authorityCitation: "IRS Form W-4", authorityUrl: url },
        ],
        exceptionsChecked: [],
        parametersUsed: refs,
        citations: collectCitations(refs, [{ label: "IRS Form W-4", url }]),
      };
    }
  }
}

export function detectExtendedRuleFromQuestion(q: string): ExtendedRuleId | null {
  const lower = q.toLowerCase();
  if (/\b(?:schedule\s*1-a|no tax on tips|overtime deduction|car loan interest)\b/.test(lower)) return "schedule_1a";
  if (/\b(?:schedule\s*c|se tax|self-employment tax|split-year mileage|rideshare|uber|lyft|door\s*dash)\b/.test(lower)) return "schedule_c_se";
  if (/\b(?:aotc|american opportunity|lifetime learning|llc|form\s*8863|1098-t|tuition credit)\b/.test(lower)) return "education_credits";
  if (/\b(?:400%\s*fpl|aptc payback|form\s*8962|1095-a|marketplace cliff|aca cliff)\b/.test(lower)) return "aca_ptc";
  if (/\b(?:1099-r|simplified method|pub\.?\s*575|pension cost|employee contributions|box 9b)\b/.test(lower)) return "pension_1099r";
  if (/\b(?:filing status|qualifying surviving spouse|qss|considered unmarried)\b/.test(lower)) return "filing_status";
  if (/\b(?:qualifying relative|tie-breaker|form\s*2120|form\s*8332|claim.*dependent)\b/.test(lower)) return "dependent_qualifier";
  if (/\b(?:prwora|t\.?d\.?\s*10064|schedule\s*3-a|mixed-status|work-valid ssn.*matrix)\b/.test(lower)) return "prwora_credits";
  if (/\b(?:refund deadline|6511|unfiled prior year|3-year refund|4164 e-file window)\b/.test(lower)) return "refund_deadlines";
  if (/\b(?:w-4|step 3|withholding adjustment)\b/.test(lower)) return "w4_withholding";
  return null;
}
