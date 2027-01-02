/**
 * Deterministic statutory tax and VITA policy rule engine.
 *
 * This module runs TypeScript statutory decision trees and three-valued
 * (`pass` | `fail` | `unknown`) missing-fact tracking over PostgreSQL
 * `tax_parameters` rows, distinct from the Z3-backed `Nash0984/rules-jawn` service.
 *
 * Combines:
 * 1. Statutory decision-tree evaluators grounded strictly in live PostgreSQL
 *    effective-dated `tax_parameters` rows (never hardcoded tax-year thresholds).
 * 2. Fact-Graph incomplete-data inference ("pass" | "fail" | "unknown") that
 *    lists exact missing facts and clickable follow-up prompts when inputs are omitted.
 * 3. Catala / Blawx-style defeasible exceptions and priority overrides checklist.
 * 4. Natural-language fact & rule-module extraction for seamless pairing with chat RAG.
 */

import {
  computeEitcAmount,
  computeTaxableSocialSecurity,
} from "./tax-computation-engine";
import {
  detectExtendedRuleFromQuestion,
  evaluateExtendedRuleById,
  EXTENDED_RULE_CATALOG,
  type ExtendedRuleId,
} from "./extended-tax-rules";

export type AssistantSourceScope =
  | "all"
  | "guides_and_numbers"
  | "irs_pubs"
  | "letters_and_rejects"
  | "corrections";

export type RuleId =
  | "vita_scope"
  | "standard_deduction"
  | "eitc"
  | "ctc"
  | "social_security"
  | "spt_residency"
  | "hardship_fpl"
  | "tax_court_post_filing"
  | ExtendedRuleId;

export type RuleVerdictStatus =
  | "determined_pass"
  | "determined_fail"
  | "needs_facts"
  | "conditional";

export type RuleConditionStatus = "pass" | "fail" | "unknown";

export type FilingStatusCode = "single" | "mfj" | "qss" | "hoh" | "mfs";

export interface TaxParameterInputRow {
  parameterKey: string;
  label: string;
  jurisdiction: string;
  taxYear: number;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  valueType: string;
  valueNumeric: number | null;
  valueText: string;
  unit: string;
  authorityCitation: string;
  authorityUrl: string;
  verifiedOn: string;
  notes: string;
}

export interface RuleStep {
  id: string;
  label: string;
  ruleText: string;
  status: RuleConditionStatus;
  calculation?: string;
  authorityCitation: string;
  authorityUrl: string;
}

export interface RuleExceptionCheck {
  id: string;
  label: string;
  status: "applies" | "not_applicable" | "check_needed";
  detail: string;
  authorityCitation: string;
}

export interface RuleParameterUsed {
  parameterKey: string;
  label: string;
  valueText: string;
  valueNumeric: number | null;
  taxYear: number;
  effectiveFrom: string | null;
  authorityCitation: string;
  authorityUrl: string;
}

export interface RuleFactInput {
  key: string;
  label: string;
  value: string;
  origin: "extracted" | "user_input";
}

export interface RuleEvaluationTrace {
  ruleId: RuleId;
  ruleTitle: string;
  taxYear: number;
  verdictStatus: RuleVerdictStatus;
  headline: string;
  summary: string;
  calculatorTab: string | null;
  calculatorLabel: string | null;
  factsUsed: RuleFactInput[];
  missingFacts: string[];
  quickFollowUps: string[];
  steps: RuleStep[];
  exceptionsChecked: RuleExceptionCheck[];
  parametersUsed: RuleParameterUsed[];
  citations: { label: string; url: string }[];
}

export interface RuleFieldOption {
  value: string;
  label: string;
}

export interface RuleFieldSpec {
  key: string;
  label: string;
  type: "number" | "boolean" | "select";
  placeholder?: string;
  hint?: string;
  options?: RuleFieldOption[];
}

export interface RulePresetScenario {
  id: string;
  label: string;
  facts: Record<string, string | number | boolean>;
}

export interface RuleCatalogEntry {
  id: RuleId;
  title: string;
  shortDescription: string;
  statuteSummary: string;
  calculatorTab: string | null;
  calculatorLabel: string | null;
  parameterKeys: string[];
  fields: RuleFieldSpec[];
  presets: RulePresetScenario[];
}

export type StructuredRuleFacts = Record<string, string | number | boolean | null | undefined>;

const BASE_FPL_URL = "https://www.irs.gov/pub/irs-pdf/i8962.pdf";
const IRS_VITA_URL =
  "https://www.irs.gov/individuals/free-tax-return-preparation-for-qualifying-taxpayers";
const IRS_SPT_URL =
  "https://www.irs.gov/individuals/international-taxpayers/substantial-presence-test";
const US_CODE_26_BASE = "https://www.govinfo.gov/link/uscode/26";
const LITC_URL = "https://www.irs.gov/advocate/low-income-taxpayer-clinics";

export const RULE_CATALOG: RuleCatalogEntry[] = [
  {
    id: "vita_scope",
    title: "VITA / TCE intake scope & Free File gate",
    shortDescription:
      "Checks household income against the VITA guideline, IRS Free File threshold, and Schedule C expense ceiling.",
    statuteSummary: "IRS Pub. 4012 Tab D; IRS VITA & Free File guidelines",
    calculatorTab: "triage",
    calculatorLabel: "Open intake scope checker",
    parameterKeys: [
      "vita_general_income_guideline",
      "irs_free_file_agi_limit",
      "vita_schedule_c_expense_limit",
    ],
    fields: [
      { key: "agi", label: "Adjusted gross income (USD)", type: "number", placeholder: "48500" },
      {
        key: "scheduleCExpenses",
        label: "Schedule C business expenses (USD)",
        type: "number",
        placeholder: "0",
      },
      { key: "hasNetLoss", label: "Schedule C shows a net loss", type: "boolean" },
      {
        key: "age",
        label: "Taxpayer age (years)",
        type: "number",
        hint: "60+ highlights TCE priority regardless of VITA income guideline.",
        placeholder: "42",
      },
    ],
    presets: [
      {
        id: "vita-eligible-gig",
        label: "Gig driver within VITA scope ($48,000 AGI, $9,500 expenses)",
        facts: { agi: 48000, scheduleCExpenses: 9500, hasNetLoss: false, age: 34 },
      },
      {
        id: "vita-free-file",
        label: "Above VITA guideline, eligible for IRS Free File ($82,000 AGI)",
        facts: { agi: 82000, scheduleCExpenses: 0, hasNetLoss: false, age: 29 },
      },
      {
        id: "vita-net-loss",
        label: "Schedule C net loss (out of scope for VITA)",
        facts: { agi: 31000, scheduleCExpenses: 18000, hasNetLoss: true, age: 45 },
      },
    ],
  },
  {
    id: "standard_deduction",
    title: "Standard deduction & age 65+ / dependent rules",
    shortDescription:
      "Computes basic standard deduction, dependent minimum limit, age/blind add-ons, and senior deduction check.",
    statuteSummary: "26 U.S.C. 63(c), 63(f), 151(d)(5); Rev. Proc. annual updates",
    calculatorTab: "obbba",
    calculatorLabel: "Open Tips, overtime & age 65 estimator",
    parameterKeys: [
      "standard_deduction_single_mfs",
      "standard_deduction_mfj_qss",
      "standard_deduction_hoh",
      "standard_deduction_dependent_minimum",
      "additional_standard_deduction_married",
      "additional_standard_deduction_unmarried",
      "schedule_1a_senior_max",
    ],
    fields: [
      {
        key: "filingStatus",
        label: "Filing status",
        type: "select",
        options: [
          { value: "single", label: "Single" },
          { value: "mfj", label: "Married Filing Jointly" },
          { value: "hoh", label: "Head of Household" },
          { value: "qss", label: "Qualifying Surviving Spouse" },
          { value: "mfs", label: "Married Filing Separately" },
        ],
      },
      { key: "age", label: "Primary filer age", type: "number", placeholder: "67" },
      { key: "spouseAge", label: "Spouse age (if joint)", type: "number", placeholder: "65" },
      { key: "isBlind", label: "Primary filer legally blind", type: "boolean" },
      { key: "spouseBlind", label: "Spouse legally blind (if joint)", type: "boolean" },
      { key: "isDependent", label: "Can be claimed as a dependent", type: "boolean" },
      {
        key: "earnedIncome",
        label: "Dependent earned income (USD)",
        type: "number",
        placeholder: "0",
      },
      { key: "mfsSpouseItemizes", label: "MFS spouse itemizes deductions", type: "boolean" },
      { key: "magi", label: "Modified AGI (for senior deduction check)", type: "number", placeholder: "52000" },
    ],
    presets: [
      {
        id: "std-senior-mfj",
        label: "Married couple, both 65+, $64,000 MAGI",
        facts: {
          filingStatus: "mfj",
          age: 68,
          spouseAge: 66,
          isBlind: false,
          spouseBlind: false,
          isDependent: false,
          magi: 64000,
        },
      },
      {
        id: "std-dependent-student",
        label: "Single dependent student with $6,200 W-2 wages",
        facts: {
          filingStatus: "single",
          age: 20,
          isDependent: true,
          earnedIncome: 6200,
        },
      },
    ],
  },
  {
    id: "eitc",
    title: "Earned Income Tax Credit (EITC) gate",
    shortDescription:
      "Evaluates investment income cap, earned income & AGI limit by child count, SSN rule, and MFS separation exception.",
    statuteSummary: "26 U.S.C. 32; IRS Pub. 596; T.D. 10064 Schedule 3-A",
    calculatorTab: "dependent",
    calculatorLabel: "Open dependent & credit checks",
    parameterKeys: [
      "eitc_max_0_children",
      "eitc_max_1_child",
      "eitc_max_2_children",
      "eitc_max_3_plus_children",
      "eitc_income_limit_0_children",
      "eitc_income_limit_joint_0_children",
      "eitc_income_limit_1_child",
      "eitc_income_limit_joint_1_child",
      "eitc_income_limit_2_children",
      "eitc_income_limit_joint_2_children",
      "eitc_income_limit_3_plus_children",
      "eitc_income_limit_joint_3_plus_children",
      "eitc_investment_income_limit",
    ],
    fields: [
      {
        key: "filingStatus",
        label: "Filing status",
        type: "select",
        options: [
          { value: "single", label: "Single" },
          { value: "mfj", label: "Married Filing Jointly" },
          { value: "hoh", label: "Head of Household" },
          { value: "qss", label: "Qualifying Surviving Spouse" },
          { value: "mfs", label: "Married Filing Separately" },
        ],
      },
      { key: "qualifyingChildren", label: "Qualifying children count", type: "number", placeholder: "2" },
      { key: "earnedIncome", label: "Earned income (USD)", type: "number", placeholder: "32000" },
      { key: "agi", label: "Adjusted gross income (USD)", type: "number", placeholder: "32500" },
      { key: "investmentIncome", label: "Investment income (USD)", type: "number", placeholder: "450" },
      { key: "hasValidSsn", label: "Filer (and spouse if MFJ) has work-valid SSN", type: "boolean" },
      {
        key: "mfsLivedApart",
        label: "If MFS, separated and lived apart last 6 months with child",
        type: "boolean",
      },
    ],
    presets: [
      {
        id: "eitc-hoh-2kids",
        label: "HoH with 2 children, $34,000 earned income, $200 interest",
        facts: {
          filingStatus: "hoh",
          qualifyingChildren: 2,
          earnedIncome: 34000,
          agi: 34200,
          investmentIncome: 200,
          hasValidSsn: true,
        },
      },
      {
        id: "eitc-invest-fail",
        label: "Investment income over cap ($14,000 interest/dividends)",
        facts: {
          filingStatus: "single",
          qualifyingChildren: 1,
          earnedIncome: 28000,
          agi: 42000,
          investmentIncome: 14000,
          hasValidSsn: true,
        },
      },
    ],
  },
  {
    id: "ctc",
    title: "Child Tax Credit & Credit for Other Dependents",
    shortDescription:
      "Evaluates maximum CTC/ODC, MAGI phaseout, ACTC refundable floor, and work-valid SSN / T.D. 10064 rules.",
    statuteSummary: "26 U.S.C. 24; Schedule 8812 instructions; T.D. 10064",
    calculatorTab: "dependent",
    calculatorLabel: "Open dependent & credit checks",
    parameterKeys: [
      "child_tax_credit_max",
      "additional_child_tax_credit_refundable_max",
      "credit_for_other_dependents_max",
      "child_tax_credit_phaseout_single",
      "child_tax_credit_phaseout_joint",
      "actc_earned_income_floor",
    ],
    fields: [
      {
        key: "filingStatus",
        label: "Filing status",
        type: "select",
        options: [
          { value: "single", label: "Single" },
          { value: "mfj", label: "Married Filing Jointly" },
          { value: "hoh", label: "Head of Household" },
          { value: "qss", label: "Qualifying Surviving Spouse" },
          { value: "mfs", label: "Married Filing Separately" },
        ],
      },
      {
        key: "qualifyingChildrenUnder17",
        label: "Qualifying children under age 17",
        type: "number",
        placeholder: "2",
      },
      { key: "otherDependents", label: "Other qualifying dependents (17+)", type: "number", placeholder: "0" },
      { key: "magi", label: "Modified AGI (USD)", type: "number", placeholder: "55000" },
      { key: "earnedIncome", label: "Earned income (USD)", type: "number", placeholder: "28000" },
      { key: "filerOrSpouseHasWorkSsn", label: "At least one filer has work-valid SSN", type: "boolean" },
      { key: "childHasWorkSsn", label: "Qualifying children have work-valid SSNs", type: "boolean" },
    ],
    presets: [
      {
        id: "ctc-two-kids",
        label: "MFJ with 2 kids under 17, $55,000 earned income, valid SSNs",
        facts: {
          filingStatus: "mfj",
          qualifyingChildrenUnder17: 2,
          otherDependents: 0,
          magi: 55000,
          earnedIncome: 55000,
          filerOrSpouseHasWorkSsn: true,
          childHasWorkSsn: true,
        },
      },
      {
        id: "ctc-itin-fallback",
        label: "Dependent child has ITIN instead of work-valid SSN",
        facts: {
          filingStatus: "hoh",
          qualifyingChildrenUnder17: 1,
          otherDependents: 0,
          magi: 32000,
          earnedIncome: 32000,
          filerOrSpouseHasWorkSsn: true,
          childHasWorkSsn: false,
        },
      },
    ],
  },
  {
    id: "social_security",
    title: "Social Security benefit taxability (provisional income)",
    shortDescription:
      "Computes provisional income, checks the MFS lived-together $0 override, and classifies the 0%, 50%, or 85% tier.",
    statuteSummary: "26 U.S.C. 86; IRS Pub. 915",
    calculatorTab: "ss-tax",
    calculatorLabel: "Open Social Security tax calculator",
    parameterKeys: [
      "social_security_base_single",
      "social_security_base_joint",
      "social_security_upper_single",
      "social_security_upper_joint",
    ],
    fields: [
      {
        key: "filingStatus",
        label: "Filing status",
        type: "select",
        options: [
          { value: "single", label: "Single" },
          { value: "mfj", label: "Married Filing Jointly" },
          { value: "hoh", label: "Head of Household" },
          { value: "qss", label: "Qualifying Surviving Spouse" },
          { value: "mfs", label: "Married Filing Separately" },
        ],
      },
      { key: "otherIncome", label: "Other taxable income (wages, pension, IRA)", type: "number", placeholder: "18000" },
      { key: "taxExemptInterest", label: "Tax-exempt interest (USD)", type: "number", placeholder: "0" },
      { key: "socialSecurityBenefits", label: "Gross Social Security (SSA-1099 Box 5)", type: "number", placeholder: "24000" },
      { key: "mfsLivedTogether", label: "If MFS, lived with spouse at any time in year", type: "boolean" },
    ],
    presets: [
      {
        id: "ss-single-mid",
        label: "Single retiree, $18,000 pension + $24,000 Social Security",
        facts: {
          filingStatus: "single",
          otherIncome: 18000,
          taxExemptInterest: 0,
          socialSecurityBenefits: 24000,
          mfsLivedTogether: false,
        },
      },
      {
        id: "ss-mfs-together",
        label: "MFS who lived with spouse ($0 base threshold override)",
        facts: {
          filingStatus: "mfs",
          otherIncome: 8000,
          taxExemptInterest: 0,
          socialSecurityBenefits: 18000,
          mfsLivedTogether: true,
        },
      },
    ],
  },
  {
    id: "spt_residency",
    title: "Substantial Presence Test (Form 1040 vs. Form 1040-NR)",
    shortDescription:
      "Runs the 31-day and 183-day weighted physical-presence test with F/J/M/Q exempt-individual overrides.",
    statuteSummary: "26 U.S.C. 7701(b)(3), (b)(5); IRS Pub. 519; Form 8843",
    calculatorTab: "spt",
    calculatorLabel: "Open 1040 vs 1040-NR residency test",
    parameterKeys: [],
    fields: [
      { key: "daysCurrentYear", label: "Non-exempt U.S. days in tax year", type: "number", placeholder: "120" },
      { key: "daysPriorYear1", label: "Non-exempt U.S. days in prior year (1/3 weight)", type: "number", placeholder: "120" },
      { key: "daysPriorYear2", label: "Non-exempt U.S. days two years prior (1/6 weight)", type: "number", placeholder: "180" },
      { key: "isExemptVisa", label: "F, J, M, or Q visa in exempt period", type: "boolean" },
    ],
    presets: [
      {
        id: "spt-f1-exempt",
        label: "F-1 student in 3rd calendar year (all days exempt -> Form 1040-NR + 8843)",
        facts: {
          daysCurrentYear: 0,
          daysPriorYear1: 0,
          daysPriorYear2: 0,
          isExemptVisa: true,
        },
      },
      {
        id: "spt-resident-weighted",
        label: "120 current days + 150 prior yr + 120 two yrs prior (meets 183 weighted)",
        facts: {
          daysCurrentYear: 120,
          daysPriorYear1: 150,
          daysPriorYear2: 120,
          isExemptVisa: false,
        },
      },
    ],
  },
  {
    id: "hardship_fpl",
    title: "250% Federal Poverty Line hardship & Offset Bypass Refund (OBR)",
    shortDescription:
      "Checks household income against 250% FPL derived from live DB parameters and flags pre-file Form 911 OBR timing.",
    statuteSummary: "26 U.S.C. 6159(f) fee waiver; H.R. 11373 Sec. 2308; Form 911 TAS",
    calculatorTab: "balance-due-hardship",
    calculatorLabel: "Open Hardship (250% FPL) & OBR check",
    parameterKeys: [
      "ptc_income_limit_household_1",
      "ptc_income_limit_household_2",
      "ptc_income_limit_household_3",
      "ptc_income_limit_household_4",
    ],
    fields: [
      { key: "householdSize", label: "Household size (1 to 12)", type: "number", placeholder: "2" },
      { key: "agi", label: "Adjusted gross income (USD)", type: "number", placeholder: "36000" },
      {
        key: "region",
        label: "Location",
        type: "select",
        options: [
          { value: "contiguous48", label: "48 states & DC" },
          { value: "alaska", label: "Alaska" },
          { value: "hawaii", label: "Hawaii" },
        ],
      },
      { key: "cannotPayLiving", label: "Paying / offset blocks basic living costs", type: "boolean" },
      { key: "expectingRefundWithDebt", label: "Expecting refund while owing federal tax debt", type: "boolean" },
    ],
    presets: [
      {
        id: "hardship-obr-hold",
        label: "Household of 2, $34,000 AGI, refund + prior tax debt (OBR hold)",
        facts: {
          householdSize: 2,
          agi: 34000,
          region: "contiguous48",
          cannotPayLiving: true,
          expectingRefundWithDebt: true,
        },
      },
      {
        id: "hardship-above",
        label: "Household of 1, $48,000 AGI (above 250% FPL)",
        facts: {
          householdSize: 1,
          agi: 48000,
          region: "contiguous48",
          cannotPayLiving: false,
          expectingRefundWithDebt: false,
        },
      },
    ],
  },
  {
    id: "tax_court_post_filing",
    title: "Post-filing IRS letters, credit bans & Tax Court S-case threshold",
    shortDescription:
      "Evaluates Small Tax Case ($100,000 ceiling), 2/10-year refundable credit ban Tax Court review, and notice deadlines.",
    statuteSummary: "H.R. 11373 Secs. 2305(b), 2312; 26 U.S.C. 6213(a), 6651(a), 7463",
    calculatorTab: "post-filing-flags",
    calculatorLabel: "Open IRS letter dates & Tax Court check",
    parameterKeys: ["late_filing_penalty_minimum"],
    fields: [
      { key: "deficiencyAmount", label: "Disputed IRS tax deficiency (USD)", type: "number", placeholder: "18500" },
      { key: "hasCreditBan", label: "Notice imposes a 2-year or 10-year credit ban", type: "boolean" },
      {
        key: "creditBanYears",
        label: "Ban length",
        type: "select",
        options: [
          { value: "2", label: "2-year ban (reckless / intentional disregard)" },
          { value: "10", label: "10-year ban (fraud)" },
        ],
      },
      { key: "taxpayerAbroad", label: "Addressed to taxpayer outside the U.S.", type: "boolean" },
    ],
    presets: [
      {
        id: "tc-scase-and-ban",
        label: "$18,500 dispute + 2-year EITC/CTC ban notice",
        facts: {
          deficiencyAmount: 18500,
          hasCreditBan: true,
          creditBanYears: "2",
          taxpayerAbroad: false,
        },
      },
      {
        id: "tc-over-100k",
        label: "$125,000 disputed tax (exceeds S-case $100,000 cap)",
        facts: {
          deficiencyAmount: 125000,
          hasCreditBan: false,
          taxpayerAbroad: false,
        },
      },
    ],
  },
  ...EXTENDED_RULE_CATALOG,
];

function findParam(
  params: readonly TaxParameterInputRow[],
  key: string,
  taxYear: number,
): TaxParameterInputRow | null {
  return (
    params.find((p) => p.parameterKey === key && p.taxYear === taxYear) ?? null
  );
}

function toParamUsed(p: TaxParameterInputRow): RuleParameterUsed {
  return {
    parameterKey: p.parameterKey,
    label: p.label,
    valueText: p.valueText,
    valueNumeric: p.valueNumeric,
    taxYear: p.taxYear,
    effectiveFrom: p.effectiveFrom,
    authorityCitation: p.authorityCitation,
    authorityUrl: p.authorityUrl,
  };
}

function dedupeParams(list: (TaxParameterInputRow | null)[]): RuleParameterUsed[] {
  const seen = new Set<string>();
  const out: RuleParameterUsed[] = [];
  for (const item of list) {
    if (!item) continue;
    const id = `${item.parameterKey}@${item.taxYear}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(toParamUsed(item));
  }
  return out;
}

function collectCitations(
  params: readonly RuleParameterUsed[],
  extra: { label: string; url: string }[] = [],
): { label: string; url: string }[] {
  const seen = new Set<string>();
  const result: { label: string; url: string }[] = [];
  for (const item of [...params.map((p) => ({ label: p.authorityCitation, url: p.authorityUrl })), ...extra]) {
    if (!item.label || !item.url.startsWith("https://")) continue;
    if (seen.has(item.url)) continue;
    seen.add(item.url);
    result.push({ label: item.label, url: item.url });
  }
  return result;
}

function readNum(facts: StructuredRuleFacts, key: string): number | null {
  const v = facts[key];
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const cleaned = Number(v.replace(/[$,\s]/g, ""));
    return Number.isFinite(cleaned) ? cleaned : null;
  }
  return null;
}

function readBool(facts: StructuredRuleFacts, key: string): boolean | null {
  const v = facts[key];
  if (typeof v === "boolean") return v;
  if (typeof v === "string") {
    const lower = v.trim().toLowerCase();
    if (lower === "true" || lower === "yes") return true;
    if (lower === "false" || lower === "no") return false;
  }
  return null;
}

function readFilingStatus(facts: StructuredRuleFacts): FilingStatusCode | null {
  const raw = String(facts["filingStatus"] ?? "")
    .trim()
    .toLowerCase();
  if (raw === "single" || raw === "mfj" || raw === "qss" || raw === "hoh" || raw === "mfs") {
    return raw;
  }
  return null;
}

function fmtUsd(value: number): string {
  return `$${Math.round(value).toLocaleString("en-US")}`;
}

function statusLabel(status: FilingStatusCode): string {
  switch (status) {
    case "single":
      return "Single";
    case "mfj":
      return "Married Filing Jointly";
    case "hoh":
      return "Head of Household";
    case "qss":
      return "Qualifying Surviving Spouse";
    case "mfs":
      return "Married Filing Separately";
  }
}

function evaluateVitaScope(
  taxYear: number,
  params: readonly TaxParameterInputRow[],
  facts: StructuredRuleFacts,
  origins: Map<string, "extracted" | "user_input">,
): RuleEvaluationTrace {
  const vitaGuide = findParam(params, "vita_general_income_guideline", taxYear);
  const freeFileLimit = findParam(params, "irs_free_file_agi_limit", taxYear);
  const schedCExpLimit = findParam(params, "vita_schedule_c_expense_limit", taxYear);
  const paramsUsed = dedupeParams([vitaGuide, freeFileLimit, schedCExpLimit]);

  const agi = readNum(facts, "agi");
  const schedCExp = readNum(facts, "scheduleCExpenses");
  const hasNetLoss = readBool(facts, "hasNetLoss");
  const age = readNum(facts, "age");

  const factsUsed: RuleFactInput[] = [];
  if (agi !== null) {
    factsUsed.push({
      key: "agi",
      label: "Adjusted gross income",
      value: fmtUsd(agi),
      origin: origins.get("agi") ?? "user_input",
    });
  }
  if (schedCExp !== null) {
    factsUsed.push({
      key: "scheduleCExpenses",
      label: "Schedule C expenses",
      value: fmtUsd(schedCExp),
      origin: origins.get("scheduleCExpenses") ?? "user_input",
    });
  }
  if (hasNetLoss !== null) {
    factsUsed.push({
      key: "hasNetLoss",
      label: "Schedule C net loss",
      value: hasNetLoss ? "Yes" : "No",
      origin: origins.get("hasNetLoss") ?? "user_input",
    });
  }
  if (age !== null) {
    factsUsed.push({
      key: "age",
      label: "Taxpayer age",
      value: `${age}`,
      origin: origins.get("age") ?? "user_input",
    });
  }

  const missingFacts: string[] = [];
  const quickFollowUps: string[] = [];
  const steps: RuleStep[] = [];
  const exceptionsChecked: RuleExceptionCheck[] = [];

  if (agi === null) {
    missingFacts.push("Household Adjusted Gross Income (AGI) to test VITA and Free File limits.");
    quickFollowUps.push(`Check VITA and IRS Free File eligibility for $48,000 AGI in tax year ${taxYear}`);
    quickFollowUps.push(`Check VITA and IRS Free File eligibility for $82,000 AGI in tax year ${taxYear}`);
  }

  const vitaNumeric = vitaGuide?.valueNumeric ?? null;
  let incomeStepStatus: RuleConditionStatus = "unknown";
  let incomeCalc = "Awaiting AGI input.";
  if (agi !== null && vitaNumeric !== null) {
    incomeStepStatus = agi <= vitaNumeric ? "pass" : "fail";
    incomeCalc = `${fmtUsd(agi)} ${agi <= vitaNumeric ? "<=" : ">"} ${fmtUsd(vitaNumeric)} (${vitaGuide!.valueText})`;
  } else if (vitaNumeric === null) {
    missingFacts.push(`Database parameter 'vita_general_income_guideline' for tax year ${taxYear}.`);
  }
  steps.push({
    id: "vita-income",
    label: "VITA general income guideline check",
    ruleText: vitaGuide
      ? `General VITA guideline is ${vitaGuide.valueText} for tax year ${taxYear}.`
      : `VITA income guideline for tax year ${taxYear} was not found in database.`,
    status: incomeStepStatus,
    calculation: incomeCalc,
    authorityCitation: vitaGuide?.authorityCitation ?? "IRS VITA program guidance",
    authorityUrl: vitaGuide?.authorityUrl ?? IRS_VITA_URL,
  });

  const freeFileNumeric = freeFileLimit?.valueNumeric ?? null;
  let ffStatus: RuleConditionStatus = "unknown";
  let ffCalc = "Awaiting AGI input.";
  if (agi !== null && freeFileNumeric !== null) {
    ffStatus = agi <= freeFileNumeric ? "pass" : "fail";
    ffCalc = `${fmtUsd(agi)} ${agi <= freeFileNumeric ? "<=" : ">"} ${fmtUsd(freeFileNumeric)} (${freeFileLimit!.valueText})`;
  } else if (freeFileNumeric === null) {
    missingFacts.push(`Database parameter 'irs_free_file_agi_limit' for tax year ${taxYear}.`);
  }
  steps.push({
    id: "free-file-income",
    label: "IRS Free File guided software AGI limit",
    ruleText: freeFileLimit
      ? `IRS Free File guided software limit is ${freeFileLimit.valueText} for tax year ${taxYear}.`
      : `IRS Free File AGI limit for tax year ${taxYear} was not found in database.`,
    status: ffStatus,
    calculation: ffCalc,
    authorityCitation: freeFileLimit?.authorityCitation ?? "IRS Free File",
    authorityUrl: freeFileLimit?.authorityUrl ?? "https://www.irs.gov/e-file-do-your-taxes-for-free",
  });

  const expCap = schedCExpLimit?.valueNumeric ?? null;
  let schedCStatus: RuleConditionStatus = "pass";
  let schedCCalc = "No Schedule C complexity reported.";
  if (hasNetLoss === true) {
    schedCStatus = "fail";
    schedCCalc = "Schedule C has a net loss (out of VITA/TCE scope).";
  } else if (schedCExp !== null && expCap !== null) {
    schedCStatus = schedCExp <= expCap ? "pass" : "fail";
    schedCCalc = `${fmtUsd(schedCExp)} ${schedCExp <= expCap ? "<=" : ">"} ${fmtUsd(expCap)} limit`;
  } else if (schedCExp === null) {
    schedCStatus = "unknown";
    schedCCalc = "Confirm whether return includes Schedule C expenses or net loss.";
  }
  steps.push({
    id: "vita-schedule-c",
    label: "Schedule C expense and net loss scope gate",
    ruleText: schedCExpLimit
      ? `VITA/TCE permits Schedule C expenses up to ${schedCExpLimit.valueText} with no net loss.`
      : "VITA/TCE limits Schedule C complexity and excludes business net losses.",
    status: schedCStatus,
    calculation: schedCCalc,
    authorityCitation: schedCExpLimit?.authorityCitation ?? "IRS Pub. 4012, Tab D",
    authorityUrl: schedCExpLimit?.authorityUrl ?? "https://www.irs.gov/pub/irs-pdf/p4012.pdf",
  });

  exceptionsChecked.push({
    id: "tce-age-60",
    label: "Tax Counseling for the Elderly (TCE / AARP Tax-Aide)",
    status: age !== null ? (age >= 60 ? "applies" : "not_applicable") : "check_needed",
    detail:
      age !== null && age >= 60
        ? "Filer is 60 or older: TCE sites have no program-wide income cap and specialize in pension/retirement returns."
        : "TCE serves filers age 60+ without a strict VITA income cap; VITA also serves disabilities and limited English.",
    authorityCitation: "IRS VITA & TCE overview",
  });
  exceptionsChecked.push({
    id: "free-file-fillable-forms",
    label: "Free File Fillable Forms fallback",
    status: ffStatus === "fail" ? "applies" : "not_applicable",
    detail:
      "If AGI exceeds IRS Free File guided software, Free File Fillable Forms has no AGI cap for self-preparers.",
    authorityCitation: "IRS Free File",
  });

  let verdictStatus: RuleVerdictStatus = "needs_facts";
  let headline = "Need income or scope details to determine VITA eligibility";
  let summary =
    "Provide AGI and any Schedule C expenses to verify VITA, TCE, and IRS Free File eligibility.";

  if (hasNetLoss === true || schedCStatus === "fail") {
    verdictStatus = "determined_fail";
    headline = "Out of VITA scope due to Schedule C limit or net loss";
    summary =
      "A business return with a net loss or Schedule C expenses above the VITA limit is out of scope. Route to a TCE exception check (only if permitted) or self-prep / paid preparer.";
  } else if (agi !== null && vitaNumeric !== null) {
    if (agi <= vitaNumeric) {
      verdictStatus = "determined_pass";
      headline = `Within tax year ${taxYear} VITA income guideline`;
      summary = `AGI of ${fmtUsd(agi)} is at or below ${vitaGuide!.valueText} (and within IRS Free File if applicable). Confirm local site capacity and out-of-scope forms.`;
    } else if (freeFileNumeric !== null && agi <= freeFileNumeric) {
      verdictStatus = age !== null && age >= 60 ? "conditional" : "determined_fail";
      headline = `Above VITA income guideline, within IRS Free File limit (${freeFileLimit!.valueText})`;
      summary =
        age !== null && age >= 60
          ? `AGI exceeds the VITA general guide (${vitaGuide!.valueText}), but age 60+ fits TCE or IRS Free File guided software (${freeFileLimit!.valueText}).`
          : `AGI exceeds VITA's general guide (${vitaGuide!.valueText}). Refer to IRS Free File guided software (up to ${freeFileLimit!.valueText}) or check local site exceptions.`;
    } else {
      verdictStatus = "determined_fail";
      headline = "Exceeds VITA guideline and IRS Free File guided income limit";
      summary = `AGI of ${fmtUsd(agi)} exceeds both VITA (${vitaGuide!.valueText}) and IRS Free File (${freeFileLimit?.valueText ?? "DB limit"}). Free File Fillable Forms remains available with no income limit.`;
    }
  }

  return {
    ruleId: "vita_scope",
    ruleTitle: "VITA / TCE intake scope & Free File gate",
    taxYear,
    verdictStatus,
    headline,
    summary,
    calculatorTab: "triage",
    calculatorLabel: "Open intake scope checker",
    factsUsed,
    missingFacts,
    quickFollowUps,
    steps,
    exceptionsChecked,
    parametersUsed: paramsUsed,
    citations: collectCitations(paramsUsed, [{ label: "IRS VITA & TCE", url: IRS_VITA_URL }]),
  };
}

function evaluateStandardDeduction(
  taxYear: number,
  params: readonly TaxParameterInputRow[],
  facts: StructuredRuleFacts,
  origins: Map<string, "extracted" | "user_input">,
): RuleEvaluationTrace {
  const stdSingle = findParam(params, "standard_deduction_single_mfs", taxYear);
  const stdMfj = findParam(params, "standard_deduction_mfj_qss", taxYear);
  const stdHoh = findParam(params, "standard_deduction_hoh", taxYear);
  const depMin = findParam(params, "standard_deduction_dependent_minimum", taxYear);
  const addMarried = findParam(params, "additional_standard_deduction_married", taxYear);
  const addUnmarried = findParam(params, "additional_standard_deduction_unmarried", taxYear);
  const seniorBonus = findParam(params, "schedule_1a_senior_max", taxYear);

  const filingStatus = readFilingStatus(facts);
  const age = readNum(facts, "age");
  const spouseAge = readNum(facts, "spouseAge");
  const isBlind = readBool(facts, "isBlind");
  const spouseBlind = readBool(facts, "spouseBlind");
  const isDependent = readBool(facts, "isDependent");
  const earnedIncome = readNum(facts, "earnedIncome");
  const mfsSpouseItemizes = readBool(facts, "mfsSpouseItemizes");
  const magi = readNum(facts, "magi");

  const factsUsed: RuleFactInput[] = [];
  if (filingStatus) {
    factsUsed.push({
      key: "filingStatus",
      label: "Filing status",
      value: statusLabel(filingStatus),
      origin: origins.get("filingStatus") ?? "user_input",
    });
  }
  if (age !== null) {
    factsUsed.push({
      key: "age",
      label: "Primary filer age",
      value: `${age}`,
      origin: origins.get("age") ?? "user_input",
    });
  }
  if (spouseAge !== null) {
    factsUsed.push({
      key: "spouseAge",
      label: "Spouse age",
      value: `${spouseAge}`,
      origin: origins.get("spouseAge") ?? "user_input",
    });
  }
  if (isDependent !== null) {
    factsUsed.push({
      key: "isDependent",
      label: "Claimed as dependent",
      value: isDependent ? "Yes" : "No",
      origin: origins.get("isDependent") ?? "user_input",
    });
  }
  if (earnedIncome !== null) {
    factsUsed.push({
      key: "earnedIncome",
      label: "Earned income",
      value: fmtUsd(earnedIncome),
      origin: origins.get("earnedIncome") ?? "user_input",
    });
  }
  if (magi !== null) {
    factsUsed.push({
      key: "magi",
      label: "Modified AGI",
      value: fmtUsd(magi),
      origin: origins.get("magi") ?? "user_input",
    });
  }

  const missingFacts: string[] = [];
  const quickFollowUps: string[] = [];
  const steps: RuleStep[] = [];
  const exceptionsChecked: RuleExceptionCheck[] = [];

  if (!filingStatus) {
    missingFacts.push("Filing status (Single, Married Filing Jointly, Head of Household, QSS, or MFS).");
    quickFollowUps.push(`What is the ${taxYear} standard deduction for Single age 65+?`);
    quickFollowUps.push(`What is the ${taxYear} standard deduction for Married Filing Jointly both age 65+?`);
    quickFollowUps.push(`What is the ${taxYear} standard deduction for Head of Household?`);
  }

  const baseParam =
    filingStatus === "mfj" || filingStatus === "qss"
      ? stdMfj
      : filingStatus === "hoh"
        ? stdHoh
        : filingStatus === "single" || filingStatus === "mfs"
          ? stdSingle
          : null;

  let baseAmount: number | null = baseParam?.valueNumeric ?? null;
  steps.push({
    id: "std-basic",
    label: "Basic standard deduction by filing status",
    ruleText: baseParam
      ? `${baseParam.label}: ${baseParam.valueText}.`
      : `Select a filing status to resolve the tax year ${taxYear} basic standard deduction.`,
    status: baseAmount !== null ? "pass" : "unknown",
    calculation: baseAmount !== null ? fmtUsd(baseAmount) : "Pending filing status",
    authorityCitation: baseParam?.authorityCitation ?? "26 U.S.C. 63(c)(2)",
    authorityUrl: baseParam?.authorityUrl ?? `${US_CODE_26_BASE}/63`,
  });

  if (filingStatus === "mfs" && mfsSpouseItemizes === true) {
    baseAmount = 0;
  }

  exceptionsChecked.push({
    id: "mfs-itemizing-override",
    label: "Married Filing Separately spouse-itemizing override (IRC 63(c)(6)(A))",
    status:
      filingStatus === "mfs"
        ? mfsSpouseItemizes === true
          ? "applies"
          : mfsSpouseItemizes === false
            ? "not_applicable"
            : "check_needed"
        : "not_applicable",
    detail:
      filingStatus === "mfs" && mfsSpouseItemizes === true
        ? "Because the other spouse itemizes deductions on a separate return, the standard deduction drops to $0."
        : "If filing MFS and the other spouse itemizes, both spouses must itemize (standard deduction becomes $0).",
    authorityCitation: "26 U.S.C. 63(c)(6)(A)",
  });

  let effectiveBasic = baseAmount;
  if (isDependent === true && baseAmount !== null && depMin?.valueNumeric !== null && depMin?.valueNumeric !== undefined) {
    if (earnedIncome === null) {
      missingFacts.push("Dependent's earned income to compute the IRC 63(c)(5) dependent standard deduction.");
      steps.push({
        id: "std-dependent",
        label: "Dependent standard deduction limitation (IRC 63(c)(5))",
        ruleText: `Limited to larger of ${fmtUsd(depMin.valueNumeric)} or earned income + $450, capped at ${fmtUsd(baseAmount)}.`,
        status: "unknown",
        calculation: "Need dependent earned income.",
        authorityCitation: depMin.authorityCitation,
        authorityUrl: depMin.authorityUrl,
      });
    } else {
      effectiveBasic = Math.min(baseAmount, Math.max(depMin.valueNumeric, earnedIncome + 450));
      steps.push({
        id: "std-dependent",
        label: "Dependent standard deduction limitation (IRC 63(c)(5))",
        ruleText: `Limited to larger of ${fmtUsd(depMin.valueNumeric)} or earned income + $450, capped at ${fmtUsd(baseAmount)}.`,
        status: "pass",
        calculation: `min(${fmtUsd(baseAmount)}, max(${fmtUsd(depMin.valueNumeric)}, ${fmtUsd(earnedIncome)} + $450)) = ${fmtUsd(effectiveBasic)}`,
        authorityCitation: depMin.authorityCitation,
        authorityUrl: depMin.authorityUrl,
      });
    }
    exceptionsChecked.push({
      id: "dependent-limit",
      label: "Dependent standard deduction cap (IRC 63(c)(5))",
      status: "applies",
      detail: `Applied dependent minimum (${depMin.valueText}) against basic deduction.`,
      authorityCitation: "26 U.S.C. 63(c)(5)",
    });
  } else {
    exceptionsChecked.push({
      id: "dependent-limit",
      label: "Dependent standard deduction cap (IRC 63(c)(5))",
      status: isDependent === false ? "not_applicable" : "check_needed",
      detail: "Applies if taxpayer can be claimed as a dependent on another person's return.",
      authorityCitation: "26 U.S.C. 63(c)(5)",
    });
  }

  const isMarriedAddon = filingStatus === "mfj" || filingStatus === "qss" || filingStatus === "mfs";
  const addParam = isMarriedAddon ? addMarried : addUnmarried;
  let addCount = 0;
  if (age !== null && age >= 65) addCount += 1;
  if (isBlind === true) addCount += 1;
  if (filingStatus === "mfj") {
    if (spouseAge !== null && spouseAge >= 65) addCount += 1;
    if (spouseBlind === true) addCount += 1;
  }

  const addUnit = addParam?.valueNumeric ?? null;
  const additionalTotal =
    baseAmount === 0 ? 0 : addUnit !== null ? addCount * addUnit : 0;

  if (filingStatus && addParam) {
    steps.push({
      id: "std-additional",
      label: "Additional deduction for age 65 or older / blind (IRC 63(f))",
      ruleText: `${addParam.label}: ${addParam.valueText}.`,
      status: age !== null ? "pass" : "unknown",
      calculation:
        age !== null && addUnit !== null
          ? `${addCount} condition(s) x ${fmtUsd(addUnit)} = ${fmtUsd(additionalTotal)}`
          : `Confirm age 65+ or blindness (${addParam.valueText} per condition).`,
      authorityCitation: addParam.authorityCitation,
      authorityUrl: addParam.authorityUrl,
    });
  }

  let seniorDeductionNote = "";
  let seniorCount = 0;
  if (age !== null && age >= 65) seniorCount += 1;
  if (filingStatus === "mfj" && spouseAge !== null && spouseAge >= 65) seniorCount += 1;
  if (seniorBonus && seniorBonus.valueNumeric !== null && seniorCount > 0) {
    const phaseStart = filingStatus === "mfj" ? 150000 : 75000;
    const withinPhase = magi === null ? null : magi <= phaseStart;
    steps.push({
      id: "std-senior-1a",
      label: "Schedule 1-A additional deduction for age 65+ (IRC 151(d)(5))",
      ruleText: `${seniorBonus.valueText} per eligible senior 65+, on top of the extra standard deduction (phases out over ${fmtUsd(phaseStart)} MAGI).`,
      status: withinPhase === null ? "unknown" : withinPhase ? "pass" : "fail",
      calculation:
        withinPhase === null
          ? `Up to ${fmtUsd(seniorCount * seniorBonus.valueNumeric)} if MAGI is at or below ${fmtUsd(phaseStart)} (MFS ineligible).`
          : withinPhase && filingStatus !== "mfs"
            ? `${seniorCount} senior(s) x ${fmtUsd(seniorBonus.valueNumeric)} = ${fmtUsd(seniorCount * seniorBonus.valueNumeric)} (check SSN/joint requirement).`
            : `MAGI exceeds ${fmtUsd(phaseStart)} phaseout start or MFS status; phased down.`,
      authorityCitation: seniorBonus.authorityCitation,
      authorityUrl: seniorBonus.authorityUrl,
    });
    if (filingStatus !== "mfs" && (withinPhase === true || withinPhase === null)) {
      seniorDeductionNote = ` Plus up to ${fmtUsd(seniorCount * seniorBonus.valueNumeric)} Schedule 1-A senior deduction (subject to MAGI phaseout at ${fmtUsd(phaseStart)}).`;
    }
  }

  const totalStd = effectiveBasic !== null ? effectiveBasic + additionalTotal : null;
  const paramsUsed = dedupeParams([
    baseParam ?? stdSingle,
    ...(baseParam ? [] : [stdMfj, stdHoh]),
    isDependent ? depMin : null,
    addParam,
    seniorCount > 0 ? seniorBonus : null,
  ]);

  let verdictStatus: RuleVerdictStatus = "needs_facts";
  let headline = `Standard deduction lookup for tax year ${taxYear}`;
  let summary = "Select filing status and age/dependent conditions to calculate the exact standard deduction.";
  if (filingStatus === "mfs" && mfsSpouseItemizes === true) {
    verdictStatus = "determined_fail";
    headline = "$0 standard deduction (spouse itemizes on separate return)";
    summary = "Under 26 U.S.C. 63(c)(6)(A), when one Married Filing Separately spouse itemizes deductions, the other spouse's standard deduction is $0.";
  } else if (totalStd !== null && filingStatus !== null) {
    verdictStatus = missingFacts.length > 0 ? "conditional" : "determined_pass";
    headline = `Tax year ${taxYear} standard deduction: ${fmtUsd(totalStd)}`;
    summary = `${statusLabel(filingStatus)}: ${fmtUsd(effectiveBasic!)} basic${
      additionalTotal > 0 ? ` + ${fmtUsd(additionalTotal)} additional (age 65+/blind)` : ""
    }.${seniorDeductionNote}`;
  }

  return {
    ruleId: "standard_deduction",
    ruleTitle: "Standard deduction & age 65+ / dependent rules",
    taxYear,
    verdictStatus,
    headline,
    summary,
    calculatorTab: "obbba",
    calculatorLabel: "Open Tips, overtime & age 65 estimator",
    factsUsed,
    missingFacts,
    quickFollowUps,
    steps,
    exceptionsChecked,
    parametersUsed: paramsUsed,
    citations: collectCitations(paramsUsed),
  };
}

function evaluateEitc(
  taxYear: number,
  params: readonly TaxParameterInputRow[],
  facts: StructuredRuleFacts,
  origins: Map<string, "extracted" | "user_input">,
): RuleEvaluationTrace {
  const investLimitParam = findParam(params, "eitc_investment_income_limit", taxYear);
  const filingStatus = readFilingStatus(facts);
  const rawChildren = readNum(facts, "qualifyingChildren");
  const childBucket = rawChildren === null ? null : Math.min(3, Math.max(0, Math.floor(rawChildren)));
  const earnedIncome = readNum(facts, "earnedIncome");
  const agi = readNum(facts, "agi");
  const investIncome = readNum(facts, "investmentIncome");
  const hasValidSsn = readBool(facts, "hasValidSsn");
  const mfsLivedApart = readBool(facts, "mfsLivedApart");

  const maxKeyMap: Record<number, string> = {
    0: "eitc_max_0_children",
    1: "eitc_max_1_child",
    2: "eitc_max_2_children",
    3: "eitc_max_3_plus_children",
  };
  const limitSingleMap: Record<number, string> = {
    0: "eitc_income_limit_0_children",
    1: "eitc_income_limit_1_child",
    2: "eitc_income_limit_2_children",
    3: "eitc_income_limit_3_plus_children",
  };
  const limitJointMap: Record<number, string> = {
    0: "eitc_income_limit_joint_0_children",
    1: "eitc_income_limit_joint_1_child",
    2: "eitc_income_limit_joint_2_children",
    3: "eitc_income_limit_joint_3_plus_children",
  };

  const isJoint = filingStatus === "mfj";
  const maxParam = childBucket !== null ? findParam(params, maxKeyMap[childBucket]!, taxYear) : null;
  const incomeLimitParam =
    childBucket !== null && filingStatus !== null
      ? findParam(
          params,
          isJoint ? limitJointMap[childBucket]! : limitSingleMap[childBucket]!,
          taxYear,
        )
      : null;

  const paramsUsed = dedupeParams([
    investLimitParam,
    maxParam ?? findParam(params, "eitc_max_0_children", taxYear),
    incomeLimitParam,
  ]);

  const factsUsed: RuleFactInput[] = [];
  if (filingStatus) {
    factsUsed.push({
      key: "filingStatus",
      label: "Filing status",
      value: statusLabel(filingStatus),
      origin: origins.get("filingStatus") ?? "user_input",
    });
  }
  if (rawChildren !== null) {
    factsUsed.push({
      key: "qualifyingChildren",
      label: "Qualifying children",
      value: `${Math.max(0, Math.floor(rawChildren))}`,
      origin: origins.get("qualifyingChildren") ?? "user_input",
    });
  }
  if (earnedIncome !== null) {
    factsUsed.push({
      key: "earnedIncome",
      label: "Earned income",
      value: fmtUsd(earnedIncome),
      origin: origins.get("earnedIncome") ?? "user_input",
    });
  }
  if (agi !== null) {
    factsUsed.push({
      key: "agi",
      label: "Adjusted gross income",
      value: fmtUsd(agi),
      origin: origins.get("agi") ?? "user_input",
    });
  }
  if (investIncome !== null) {
    factsUsed.push({
      key: "investmentIncome",
      label: "Investment income",
      value: fmtUsd(investIncome),
      origin: origins.get("investmentIncome") ?? "user_input",
    });
  }
  if (hasValidSsn !== null) {
    factsUsed.push({
      key: "hasValidSsn",
      label: "Work-valid SSN",
      value: hasValidSsn ? "Yes" : "No (ITIN / non-work)",
      origin: origins.get("hasValidSsn") ?? "user_input",
    });
  }

  const missingFacts: string[] = [];
  const quickFollowUps: string[] = [];
  if (!filingStatus) missingFacts.push("Filing status (Single, HoH, MFJ, QSS, or MFS).");
  if (childBucket === null) missingFacts.push("Number of qualifying children (0, 1, 2, or 3+).");
  if (earnedIncome === null && agi === null) missingFacts.push("Earned income and Adjusted Gross Income.");
  if (missingFacts.length > 0) {
    quickFollowUps.push(
      `Check ${taxYear} EITC eligibility for HoH with 2 children earning $34,000 and $200 investment income`,
    );
    quickFollowUps.push(
      `What is the ${taxYear} EITC maximum credit and investment income limit?`,
    );
  }

  const steps: RuleStep[] = [];
  const exceptionsChecked: RuleExceptionCheck[] = [];

  const ssnStatus: RuleConditionStatus =
    hasValidSsn === null ? "unknown" : hasValidSsn ? "pass" : "fail";
  steps.push({
    id: "eitc-ssn",
    label: "Work-valid Social Security number requirement (IRC 32(m))",
    ruleText:
      "Filer (and both spouses if Married Filing Jointly) plus each qualifying child must have a work-valid SSN issued on or before the return due date (ITINs are not eligible for EITC).",
    status: ssnStatus,
    calculation:
      hasValidSsn === true
        ? "Work-valid SSN confirmed."
        : hasValidSsn === false
          ? "ITIN or non-work SSN bars EITC (check Credit for Other Dependents or CTC instead)."
          : "Confirm valid work SSN by due date.",
    authorityCitation: "26 U.S.C. 32(m); IRS Pub. 596 Rule 2",
    authorityUrl: "https://www.irs.gov/pub/irs-pdf/p596.pdf",
  });

  const mfsBlocksEitc = filingStatus === "mfs" && mfsLivedApart !== true;
  exceptionsChecked.push({
    id: "eitc-mfs-exception",
    label: "Married Filing Separately separated-spouse exception (IRC 32(d)(2)(B))",
    status:
      filingStatus === "mfs"
        ? mfsLivedApart === true
          ? "applies"
          : mfsLivedApart === false
            ? "not_applicable"
            : "check_needed"
        : "not_applicable",
    detail:
      "MFS filers normally cannot claim EITC unless they have a qualifying child living with them over half the year AND either lived apart for the last 6 months or have a separation decree.",
    authorityCitation: "26 U.S.C. 32(d)(2)(B)",
  });

  exceptionsChecked.push({
    id: "eitc-td10064",
    label: "Schedule 3-A / T.D. 10064 refundable credit citizenship/status check",
    status: "check_needed",
    detail:
      "Starting tax year 2026, Schedule 3-A requires the filer (self-certification) to meet T.D. 10064 qualified status rules for the refundable EITC.",
    authorityCitation: "T.D. 10064 (91 FR 85190)",
  });

  let invStatus: RuleConditionStatus = "unknown";
  let invCalc = "Awaiting investment income amount.";
  const invCap = investLimitParam?.valueNumeric ?? null;
  if (investIncome !== null && invCap !== null) {
    invStatus = investIncome <= invCap ? "pass" : "fail";
    invCalc = `${fmtUsd(investIncome)} ${investIncome <= invCap ? "<=" : ">"} ${fmtUsd(invCap)} limit`;
  } else if (invCap === null) {
    missingFacts.push(`Database parameter 'eitc_investment_income_limit' for tax year ${taxYear}.`);
  }
  steps.push({
    id: "eitc-investment",
    label: "Disqualified investment income ceiling (IRC 32(i))",
    ruleText: investLimitParam
      ? `Investment income must not exceed ${investLimitParam.valueText} in tax year ${taxYear}.`
      : `Investment income limit for ${taxYear} not found in database.`,
    status: invStatus,
    calculation: invCalc,
    authorityCitation: investLimitParam?.authorityCitation ?? "26 U.S.C. 32(i)",
    authorityUrl: investLimitParam?.authorityUrl ?? `${US_CODE_26_BASE}/32`,
  });

  const maxIncomeToTest =
    earnedIncome !== null && agi !== null
      ? Math.max(earnedIncome, agi)
      : earnedIncome ?? agi;
  const incCap = incomeLimitParam?.valueNumeric ?? null;
  let incStatus: RuleConditionStatus = "unknown";
  let incCalc = "Need filing status, qualifying children count, and earned income / AGI.";
  if (maxIncomeToTest !== null && incCap !== null) {
    incStatus = maxIncomeToTest < incCap ? "pass" : "fail";
    incCalc = `${fmtUsd(maxIncomeToTest)} ${maxIncomeToTest < incCap ? "<" : ">="} ${fmtUsd(incCap)} completed phaseout`;
  }
  steps.push({
    id: "eitc-income-limit",
    label: "Earned income and AGI phaseout ceiling",
    ruleText: incomeLimitParam
      ? `${incomeLimitParam.label}: ${incomeLimitParam.valueText}.`
      : "Compare both earned income and AGI against the EITC phaseout limit for filing status and child count.",
    status: incStatus,
    calculation: incCalc,
    authorityCitation: incomeLimitParam?.authorityCitation ?? "26 U.S.C. 32",
    authorityUrl: incomeLimitParam?.authorityUrl ?? `${US_CODE_26_BASE}/32`,
  });

  const hardFail =
    hasValidSsn === false ||
    invStatus === "fail" ||
    incStatus === "fail" ||
    (filingStatus === "mfs" && mfsLivedApart === false);

  let verdictStatus: RuleVerdictStatus = "needs_facts";
  let headline = `EITC rules check for tax year ${taxYear}`;
  let summary = `Maximum EITC for ${taxYear}: ${
    maxParam ? `${maxParam.valueText} (${childBucket} ${childBucket === 1 ? "child" : "children"})` : "select child count (0 to 3+)"
  }. Investment income limit: ${investLimitParam?.valueText ?? "check DB"}.`;

  if (hardFail) {
    verdictStatus = "determined_fail";
    headline = "Ineligible for EITC based on supplied facts";
    summary = mfsBlocksEitc
      ? "Married Filing Separately generally bars EITC unless the IRC 32(d)(2)(B) separated-spouse exception applies."
      : hasValidSsn === false
        ? "An ITIN or non-work SSN disqualifies the EITC claim under IRC 32(m)."
        : invStatus === "fail"
          ? `Investment income of ${fmtUsd(investIncome!)} exceeds the ${investLimitParam!.valueText} ceiling.`
          : `Income (${fmtUsd(maxIncomeToTest!)}) meets or exceeds the ${incomeLimitParam!.valueText} EITC phaseout limit.`;
  } else {
    const exactEitc =
      filingStatus && childBucket !== null && earnedIncome !== null && agi !== null
        ? computeEitcAmount(
            {
              filingStatus,
              qualifyingChildren: childBucket,
              earnedIncome,
              agi,
              investmentIncome: investIncome ?? 0,
              hasValidSsn,
              mfsLivedApart,
              age: readNum(facts, "age"),
            },
            params,
            taxYear,
          )
        : null;

    if (exactEitc && exactEitc.estimatedCredit !== null && incStatus === "pass" && invStatus !== "fail" && !mfsBlocksEitc) {
      steps.push({
        id: "eitc-dollar-estimate",
        label: "Estimated EITC credit amount (IRC 32(b) formula)",
        ruleText: exactEitc.methodologyNote,
        status: hasValidSsn === true ? "pass" : "unknown",
        calculation: `Estimated credit: ${fmtUsd(exactEitc.estimatedCredit)} (phase-in ${Math.round(exactEitc.phaseInRate * 100)}%, phase-out ${Math.round(exactEitc.phaseOutRate * 10000) / 100}% starting at ${fmtUsd(exactEitc.phaseOutStart)})`,
        authorityCitation: exactEitc.citation,
        authorityUrl: `${US_CODE_26_BASE}/32`,
      });
    }

    if (incStatus === "pass" && invStatus !== "fail" && hasValidSsn === true && !mfsBlocksEitc) {
      verdictStatus = "determined_pass";
      headline =
        exactEitc?.estimatedCredit != null
          ? `Estimated EITC: ${fmtUsd(exactEitc.estimatedCredit)} (max ${maxParam?.valueText ?? "DB max"})`
          : `Income & investment tests pass (up to ${maxParam?.valueText ?? "DB max"})`;
      summary = `Both income (${fmtUsd(maxIncomeToTest!)}) and investment income pass tax year ${taxYear} thresholds.${
        exactEitc?.estimatedCredit != null
          ? ` Formula estimate is ${fmtUsd(exactEitc.estimatedCredit)} (confirm exact $50 IRS table bracket in software and T.D. 10064 / Schedule 3-A status).`
          : " Exact credit depends on EITC table worksheet in tax software and T.D. 10064 / Schedule 3-A self-certification."
      }`;
    } else if (incStatus === "pass" && invStatus !== "fail") {
      verdictStatus = "conditional";
      headline =
        exactEitc?.estimatedCredit != null
          ? `Conditional EITC estimate: ${fmtUsd(exactEitc.estimatedCredit)}`
          : `Income passes EITC ceiling (up to ${maxParam?.valueText ?? "DB max"})`;
      summary = `Income is under the ${incomeLimitParam!.valueText} threshold; verify investment income <= ${investLimitParam?.valueText ?? "limit"} and work-valid SSNs.`;
    }
  }

  return {
    ruleId: "eitc",
    ruleTitle: "Earned Income Tax Credit (EITC) gate",
    taxYear,
    verdictStatus,
    headline,
    summary,
    calculatorTab: "dependent",
    calculatorLabel: "Open dependent & credit checks",
    factsUsed,
    missingFacts,
    quickFollowUps,
    steps,
    exceptionsChecked,
    parametersUsed: paramsUsed,
    citations: collectCitations(paramsUsed),
  };
}

function evaluateCtc(
  taxYear: number,
  params: readonly TaxParameterInputRow[],
  facts: StructuredRuleFacts,
  origins: Map<string, "extracted" | "user_input">,
): RuleEvaluationTrace {
  const ctcMaxParam = findParam(params, "child_tax_credit_max", taxYear);
  const actcMaxParam = findParam(params, "additional_child_tax_credit_refundable_max", taxYear);
  const odcMaxParam = findParam(params, "credit_for_other_dependents_max", taxYear);
  const phaseSingle = findParam(params, "child_tax_credit_phaseout_single", taxYear);
  const phaseJoint = findParam(params, "child_tax_credit_phaseout_joint", taxYear);
  const actcFloorParam = findParam(params, "actc_earned_income_floor", taxYear);

  const paramsUsed = dedupeParams([
    ctcMaxParam,
    actcMaxParam,
    odcMaxParam,
    phaseSingle,
    phaseJoint,
    actcFloorParam,
  ]);

  const filingStatus = readFilingStatus(facts);
  const childrenUnder17 = readNum(facts, "qualifyingChildrenUnder17");
  const otherDeps = readNum(facts, "otherDependents");
  const magi = readNum(facts, "magi");
  const earnedIncome = readNum(facts, "earnedIncome");
  const filerHasWorkSsn = readBool(facts, "filerOrSpouseHasWorkSsn");
  const childHasWorkSsn = readBool(facts, "childHasWorkSsn");

  const factsUsed: RuleFactInput[] = [];
  if (filingStatus) {
    factsUsed.push({
      key: "filingStatus",
      label: "Filing status",
      value: statusLabel(filingStatus),
      origin: origins.get("filingStatus") ?? "user_input",
    });
  }
  if (childrenUnder17 !== null) {
    factsUsed.push({
      key: "qualifyingChildrenUnder17",
      label: "Children under 17",
      value: `${Math.max(0, Math.floor(childrenUnder17))}`,
      origin: origins.get("qualifyingChildrenUnder17") ?? "user_input",
    });
  }
  if (otherDeps !== null && otherDeps > 0) {
    factsUsed.push({
      key: "otherDependents",
      label: "Other dependents",
      value: `${Math.floor(otherDeps)}`,
      origin: origins.get("otherDependents") ?? "user_input",
    });
  }
  if (magi !== null) {
    factsUsed.push({
      key: "magi",
      label: "Modified AGI",
      value: fmtUsd(magi),
      origin: origins.get("magi") ?? "user_input",
    });
  }
  if (earnedIncome !== null) {
    factsUsed.push({
      key: "earnedIncome",
      label: "Earned income",
      value: fmtUsd(earnedIncome),
      origin: origins.get("earnedIncome") ?? "user_input",
    });
  }

  const missingFacts: string[] = [];
  const quickFollowUps: string[] = [];
  if (childrenUnder17 === null && otherDeps === null) {
    missingFacts.push("Number of qualifying children under age 17 (or other dependents).");
    quickFollowUps.push(
      `Calculate ${taxYear} Child Tax Credit for MFJ with 2 children under 17 and $55,000 earned income`,
    );
    quickFollowUps.push(
      `What if a child has an ITIN instead of a work SSN for the ${taxYear} Child Tax Credit?`,
    );
  }

  const steps: RuleStep[] = [];
  const exceptionsChecked: RuleExceptionCheck[] = [];

  const ctcEligibleKids =
    childrenUnder17 === null ? null : Math.max(0, Math.floor(childrenUnder17));
  const odcCount = otherDeps === null ? 0 : Math.max(0, Math.floor(otherDeps));
  const ssnPass =
    filerHasWorkSsn === null && childHasWorkSsn === null
      ? null
      : filerHasWorkSsn !== false && childHasWorkSsn !== false;

  steps.push({
    id: "ctc-ssn-rule",
    label: "Work-valid SSN check (filer/spouse + child)",
    ruleText:
      "For CTC/ACTC, the qualifying child needs a work-valid SSN, and at least one spouse (on MFJ) or the filer needs a work-valid SSN. Dependents with ITINs still qualify for Credit for Other Dependents ($500).",
    status: ssnPass === null ? "unknown" : ssnPass ? "pass" : "fail",
    calculation:
      ssnPass === true
        ? "Work-valid SSNs present."
        : ssnPass === false
          ? "Missing work-valid SSN shifts eligible children to Credit for Other Dependents ($500 nonrefundable per dependent) if filer & child meet ITIN rules."
          : "Confirm filer/spouse and child SSN status.",
    authorityCitation: "26 U.S.C. 24(h)(7); IRS Schedule 8812 instructions",
    authorityUrl: "https://www.irs.gov/pub/irs-pdf/i1040s8.pdf",
  });

  const ctcMax = ctcMaxParam?.valueNumeric ?? null;
  const odcMax = odcMaxParam?.valueNumeric ?? null;
  const phaseParam = filingStatus === "mfj" ? phaseJoint : phaseSingle;
  const phaseThreshold = phaseParam?.valueNumeric ?? null;

  let grossCredit = 0;
  let phaseoutReduction = 0;
  let netMaxCredit: number | null = null;
  if (ctcEligibleKids !== null && ctcMax !== null && odcMax !== null) {
    if (ssnPass === false) {
      grossCredit = (ctcEligibleKids + odcCount) * odcMax;
    } else {
      grossCredit = ctcEligibleKids * ctcMax + odcCount * odcMax;
    }
    if (magi !== null && phaseThreshold !== null && magi > phaseThreshold) {
      const stepsOver = Math.ceil((magi - phaseThreshold) / 1000);
      phaseoutReduction = stepsOver * 50;
    }
    netMaxCredit = Math.max(0, grossCredit - phaseoutReduction);
  }

  steps.push({
    id: "ctc-gross-phaseout",
    label: "Gross CTC / ODC and MAGI phaseout (IRC 24(h)(3))",
    ruleText:
      ctcMaxParam && phaseParam
        ? `CTC is ${ctcMaxParam.valueText} per child under 17 (${odcMaxParam?.valueText ?? "$500"} per other dependent). Credit reduces by $50 per $1,000 over ${phaseParam.valueText}.`
        : "Compute gross credit less MAGI phaseout.",
    status: netMaxCredit !== null ? "pass" : "unknown",
    calculation:
      netMaxCredit !== null
        ? `${fmtUsd(grossCredit)} gross - ${fmtUsd(phaseoutReduction)} phaseout = ${fmtUsd(netMaxCredit)} max total credit`
        : "Need child count and MAGI.",
    authorityCitation: phaseParam?.authorityCitation ?? "26 U.S.C. 24(h)(3)",
    authorityUrl: phaseParam?.authorityUrl ?? `${US_CODE_26_BASE}/24`,
  });

  const actcCap = actcMaxParam?.valueNumeric ?? null;
  const actcFloor = actcFloorParam?.valueNumeric ?? null;
  let actcCeiling: number | null = null;
  if (
    ctcEligibleKids !== null &&
    earnedIncome !== null &&
    actcCap !== null &&
    actcFloor !== null &&
    ssnPass !== false
  ) {
    const earnedPortion = Math.max(0, earnedIncome - actcFloor) * 0.15;
    const capByKids = ctcEligibleKids * actcCap;
    const creditCap = netMaxCredit ?? capByKids;
    actcCeiling = Math.min(earnedPortion, capByKids, creditCap);
  }
  steps.push({
    id: "ctc-actc-refundable",
    label: "Additional Child Tax Credit (ACTC) refundable cap",
    ruleText:
      actcMaxParam && actcFloorParam
        ? `Refundable ACTC is 15% of earned income over ${actcFloorParam.valueText}, up to ${actcMaxParam.valueText} per qualifying child.`
        : "Refundable ACTC equals 15% of earned income above statutory floor.",
    status: ssnPass === false ? "fail" : actcCeiling !== null ? "pass" : "unknown",
    calculation:
      ssnPass === false
        ? "$0 refundable ACTC without qualifying work SSNs."
        : actcCeiling !== null
          ? `Up to ${fmtUsd(actcCeiling)} refundable if nonrefundable CTC exceeds tax liability.`
          : "Provide earned income to estimate refundable ACTC.",
    authorityCitation: actcMaxParam?.authorityCitation ?? "26 U.S.C. 24(d)",
    authorityUrl: actcMaxParam?.authorityUrl ?? `${US_CODE_26_BASE}/24`,
  });

  exceptionsChecked.push({
    id: "ctc-mfj-mixed-itin",
    label: "MFJ one-spouse SSN rule vs. single/HoH ITIN rule",
    status: filingStatus === "mfj" ? "applies" : "check_needed",
    detail:
      "On a joint return, one spouse having a work-valid SSN (while the other has an ITIN) satisfies the filer SSN test for CTC/ACTC if the child also has a work-valid SSN.",
    authorityCitation: "IRS Schedule 8812 instructions",
  });
  exceptionsChecked.push({
    id: "ctc-schedule-3a",
    label: "T.D. 10064 / Schedule 3-A refundable portion gate",
    status: "check_needed",
    detail:
      "For tax year 2026+, refundable ACTC is also governed by T.D. 10064 self-certification on Schedule 3-A (not required for the nonrefundable CTC or ODC).",
    authorityCitation: "T.D. 10064 (91 FR 85190)",
  });

  let verdictStatus: RuleVerdictStatus = "needs_facts";
  let headline = `Child Tax Credit rules for tax year ${taxYear}`;
  let summary = `Maximum CTC is ${ctcMaxParam?.valueText ?? "check DB"} per child under 17 (up to ${actcMaxParam?.valueText ?? "check DB"} refundable as ACTC) and ${odcMaxParam?.valueText ?? "check DB"} for other dependents.`;
  if (ssnPass === false && netMaxCredit !== null) {
    verdictStatus = "conditional";
    headline = `Ineligible for CTC without work SSN; Credit for Other Dependents up to ${fmtUsd(netMaxCredit)}`;
    summary = `When a child or unmarried filer uses an ITIN instead of a work-valid SSN, CTC/ACTC is disallowed, but nonrefundable Credit for Other Dependents (${odcMaxParam?.valueText ?? "$500"}) may apply.`;
  } else if (netMaxCredit !== null) {
    verdictStatus = actcCeiling !== null ? "determined_pass" : "conditional";
    headline = `Estimated max total CTC/ODC: ${fmtUsd(netMaxCredit)}`;
    summary = `${
      actcCeiling !== null
        ? `Up to ${fmtUsd(actcCeiling)} may be refundable as ACTC (15% of earned income above ${actcFloorParam?.valueText ?? "$2,500"}).`
        : "Provide earned income to check refundable ACTC ceiling."
    } Confirm dependency, residency, and Schedule 3-A status.`;
  }

  return {
    ruleId: "ctc",
    ruleTitle: "Child Tax Credit & Credit for Other Dependents",
    taxYear,
    verdictStatus,
    headline,
    summary,
    calculatorTab: "dependent",
    calculatorLabel: "Open dependent & credit checks",
    factsUsed,
    missingFacts,
    quickFollowUps,
    steps,
    exceptionsChecked,
    parametersUsed: paramsUsed,
    citations: collectCitations(paramsUsed),
  };
}

function evaluateSocialSecurity(
  taxYear: number,
  params: readonly TaxParameterInputRow[],
  facts: StructuredRuleFacts,
  origins: Map<string, "extracted" | "user_input">,
): RuleEvaluationTrace {
  const baseSingle = findParam(params, "social_security_base_single", taxYear);
  const baseJoint = findParam(params, "social_security_base_joint", taxYear);
  const upperSingle = findParam(params, "social_security_upper_single", taxYear);
  const upperJoint = findParam(params, "social_security_upper_joint", taxYear);
  const paramsUsed = dedupeParams([baseSingle, baseJoint, upperSingle, upperJoint]);

  const filingStatus = readFilingStatus(facts);
  const otherIncome = readNum(facts, "otherIncome") ?? 0;
  const taxExempt = readNum(facts, "taxExemptInterest") ?? 0;
  const ssBenefits = readNum(facts, "socialSecurityBenefits");
  const mfsLivedTogether = readBool(facts, "mfsLivedTogether");

  const factsUsed: RuleFactInput[] = [];
  if (filingStatus) {
    factsUsed.push({
      key: "filingStatus",
      label: "Filing status",
      value: statusLabel(filingStatus),
      origin: origins.get("filingStatus") ?? "user_input",
    });
  }
  if (readNum(facts, "otherIncome") !== null) {
    factsUsed.push({
      key: "otherIncome",
      label: "Other taxable income",
      value: fmtUsd(otherIncome),
      origin: origins.get("otherIncome") ?? "user_input",
    });
  }
  if (ssBenefits !== null) {
    factsUsed.push({
      key: "socialSecurityBenefits",
      label: "Social Security benefits (SSA-1099 Box 5)",
      value: fmtUsd(ssBenefits),
      origin: origins.get("socialSecurityBenefits") ?? "user_input",
    });
  }

  const missingFacts: string[] = [];
  const quickFollowUps: string[] = [];
  if (!filingStatus) missingFacts.push("Filing status (Single/HoH vs. MFJ vs. MFS).");
  if (ssBenefits === null) missingFacts.push("Gross Social Security benefits (SSA-1099 Box 5).");
  if (missingFacts.length > 0) {
    quickFollowUps.push(
      `Check Social Security taxability for Single with $18,000 other income and $24,000 benefits`,
    );
    quickFollowUps.push(
      `How does Married Filing Separately living together affect Social Security taxability?`,
    );
  }

  const provisional =
    ssBenefits !== null ? otherIncome + taxExempt + 0.5 * ssBenefits : null;

  const isJoint = filingStatus === "mfj";
  const mfsOverride = filingStatus === "mfs" && mfsLivedTogether === true;
  const activeBase = mfsOverride
    ? 0
    : isJoint
      ? baseJoint?.valueNumeric ?? null
      : baseSingle?.valueNumeric ?? null;
  const activeUpper = mfsOverride
    ? 0
    : isJoint
      ? upperJoint?.valueNumeric ?? null
      : upperSingle?.valueNumeric ?? null;

  const steps: RuleStep[] = [
    {
      id: "ss-provisional",
      label: "Compute provisional income (MAGI + 50% of SSA-1099 Box 5)",
      ruleText: "Provisional income = other income + tax-exempt interest + 50% of Social Security benefits.",
      status: provisional !== null ? "pass" : "unknown",
      calculation:
        provisional !== null
          ? `${fmtUsd(otherIncome)} + ${fmtUsd(taxExempt)} + 50% of ${fmtUsd(ssBenefits!)} = ${fmtUsd(provisional)}`
          : "Need other income and SSA-1099 Box 5 benefits.",
      authorityCitation: "26 U.S.C. 86(b)",
      authorityUrl: `${US_CODE_26_BASE}/86`,
    },
  ];

  const exceptionsChecked: RuleExceptionCheck[] = [
    {
      id: "ss-mfs-override",
      label: "MFS lived-together $0 base override (26 U.S.C. 86(c)(2))",
      status:
        filingStatus === "mfs"
          ? mfsLivedTogether === true
            ? "applies"
            : mfsLivedTogether === false
              ? "not_applicable"
              : "check_needed"
          : "not_applicable",
      detail:
        "If Married Filing Separately and the spouses lived together at ANY time during the tax year, both base and upper thresholds drop to $0 (up to 85% taxable immediately).",
      authorityCitation: "26 U.S.C. 86(c)(2)",
    },
  ];

  let tierLabel = "unknown";
  let tierStatus: RuleConditionStatus = "unknown";
  let tierCalc = "Awaiting filing status and provisional income.";
  if (provisional !== null && filingStatus !== null && activeBase !== null && activeUpper !== null) {
    if (provisional <= activeBase) {
      tierLabel = "0% taxable";
      tierStatus = "pass";
      tierCalc = `${fmtUsd(provisional)} <= ${fmtUsd(activeBase)} base amount`;
    } else if (provisional <= activeUpper) {
      tierLabel = "up to 50% taxable";
      tierStatus = "fail";
      tierCalc = `${fmtUsd(provisional)} between ${fmtUsd(activeBase)} and ${fmtUsd(activeUpper)}`;
    } else {
      tierLabel = "up to 85% taxable";
      tierStatus = "fail";
      tierCalc = `${fmtUsd(provisional)} > ${fmtUsd(activeUpper)} upper tier`;
    }
  }
  steps.push({
    id: "ss-tier",
    label: "Compare provisional income to statutory base and 85% tiers",
    ruleText:
      mfsOverride
        ? "Base and upper thresholds are $0 because MFS spouses lived together."
        : isJoint
          ? `Joint thresholds: ${baseJoint?.valueText ?? "base"} (50% tier) and ${upperJoint?.valueText ?? "upper"} (85% tier).`
          : `Single/HoH/QSS/MFS-apart thresholds: ${baseSingle?.valueText ?? "base"} (50% tier) and ${upperSingle?.valueText ?? "upper"} (85% tier).`,
    status: tierStatus,
    calculation: tierCalc,
    authorityCitation: "26 U.S.C. 86(a), (c)",
    authorityUrl: `${US_CODE_26_BASE}/86`,
  });

  const ssExact =
    filingStatus !== null && ssBenefits !== null
      ? computeTaxableSocialSecurity(
          {
            filingStatus,
            totalSsBenefits: ssBenefits,
            otherTaxableIncome: otherIncome,
            taxExemptInterest: taxExempt,
            mfsLivedTogether: mfsLivedTogether === true,
          },
          params,
          taxYear,
        )
      : null;

  if (ssExact) {
    steps.push({
      id: "ss-taxable-dollars",
      label: "Taxable Social Security amount (Pub. 915 Worksheet 1)",
      ruleText: "Exact dollar portion of SSA-1099 Box 5 reported on Form 1040 line 6b.",
      status: ssExact.taxableAmount === 0 ? "pass" : "fail",
      calculation: `${fmtUsd(Math.round(ssExact.taxableAmount))} taxable (${ssExact.percentTaxable}% of benefits)`,
      authorityCitation: ssExact.citation,
      authorityUrl: "https://www.irs.gov/pub/irs-pdf/p915.pdf",
    });
  }

  let verdictStatus: RuleVerdictStatus = "needs_facts";
  let headline = "Social Security taxability thresholds";
  let summary = `Base threshold: ${baseSingle?.valueText ?? "$25,000"} non-joint / ${baseJoint?.valueText ?? "$32,000"} joint; 85% tier: ${upperSingle?.valueText ?? "$34,000"} non-joint / ${upperJoint?.valueText ?? "$44,000"} joint.`;

  if (provisional !== null && filingStatus !== null && tierLabel !== "unknown") {
    verdictStatus = tierLabel === "0% taxable" ? "determined_pass" : "conditional";
    headline = ssExact
      ? `Taxable Social Security: ${fmtUsd(Math.round(ssExact.taxableAmount))} (${ssExact.tier} taxable)`
      : `Social Security tier: ${tierLabel}`;
    summary = `Provisional income is ${fmtUsd(provisional)}. ${
      tierLabel === "0% taxable"
        ? "Benefits are not subject to federal income tax."
        : ssExact
          ? `Estimated Form 1040 line 6b taxable amount is ${fmtUsd(Math.round(ssExact.taxableAmount))} (${ssExact.percentTaxable}% of benefits) per IRS Pub. 915 Worksheet 1.`
          : `Compute the exact dollar taxable amount via the IRS Pub. 915 worksheet (${tierLabel}).`
    }`;
  }

  return {
    ruleId: "social_security",
    ruleTitle: "Social Security benefit taxability (provisional income)",
    taxYear,
    verdictStatus,
    headline,
    summary,
    calculatorTab: "ss-tax",
    calculatorLabel: "Open Social Security tax calculator",
    factsUsed,
    missingFacts,
    quickFollowUps,
    steps,
    exceptionsChecked,
    parametersUsed: paramsUsed,
    citations: collectCitations(paramsUsed),
  };
}

function evaluateSptResidency(
  taxYear: number,
  params: readonly TaxParameterInputRow[],
  facts: StructuredRuleFacts,
  origins: Map<string, "extracted" | "user_input">,
): RuleEvaluationTrace {
  const days0 = readNum(facts, "daysCurrentYear");
  const days1 = readNum(facts, "daysPriorYear1") ?? 0;
  const days2 = readNum(facts, "daysPriorYear2") ?? 0;
  const isExemptVisa = readBool(facts, "isExemptVisa");

  const factsUsed: RuleFactInput[] = [];
  if (days0 !== null) {
    factsUsed.push({
      key: "daysCurrentYear",
      label: `Non-exempt U.S. days in ${taxYear}`,
      value: `${days0}`,
      origin: origins.get("daysCurrentYear") ?? "user_input",
    });
  }
  if (readNum(facts, "daysPriorYear1") !== null) {
    factsUsed.push({
      key: "daysPriorYear1",
      label: `Non-exempt days in ${taxYear - 1} (1/3 weight)`,
      value: `${days1}`,
      origin: origins.get("daysPriorYear1") ?? "user_input",
    });
  }
  if (readNum(facts, "daysPriorYear2") !== null) {
    factsUsed.push({
      key: "daysPriorYear2",
      label: `Non-exempt days in ${taxYear - 2} (1/6 weight)`,
      value: `${days2}`,
      origin: origins.get("daysPriorYear2") ?? "user_input",
    });
  }
  if (isExemptVisa !== null) {
    factsUsed.push({
      key: "isExemptVisa",
      label: "F/J/M/Q exempt visa period",
      value: isExemptVisa ? "Yes" : "No",
      origin: origins.get("isExemptVisa") ?? "user_input",
    });
  }

  const missingFacts: string[] = [];
  const quickFollowUps: string[] = [];
  if (days0 === null && isExemptVisa !== true) {
    missingFacts.push(`Number of non-exempt days physically present in the U.S. during ${taxYear}.`);
    quickFollowUps.push("F-1 student in 3rd calendar year: Form 1040 or Form 1040-NR?");
    quickFollowUps.push("120 days this year, 150 last year, 120 two years ago: resident or nonresident?");
  }

  const weighted =
    days0 !== null ? Number((days0 + days1 / 3 + days2 / 6).toFixed(2)) : null;

  const steps: RuleStep[] = [
    {
      id: "spt-exempt-check",
      label: "Exempt individual exclusion (F, J, M, Q students & teachers)",
      ruleText:
        "Days as an exempt F/J/M/Q student (generally first 5 calendar years) or teacher/trainee (generally 2 of last 6 years) do not count toward SPT; file Form 8843.",
      status: isExemptVisa === true ? "fail" : isExemptVisa === false ? "pass" : "unknown",
      calculation:
        isExemptVisa === true
          ? "Exempt period applies: countable SPT days = 0 -> Nonresident (Form 1040-NR + Form 8843)."
          : "Count non-exempt physical presence days.",
      authorityCitation: "26 U.S.C. 7701(b)(5); IRS Pub. 519",
      authorityUrl: IRS_SPT_URL,
    },
    {
      id: "spt-31-day",
      label: "31-day current tax year minimum test (26 U.S.C. 7701(b)(3)(A)(i))",
      ruleText: `Must be present at least 31 non-exempt days in tax year ${taxYear}.`,
      status: isExemptVisa === true ? "fail" : days0 === null ? "unknown" : days0 >= 31 ? "pass" : "fail",
      calculation: days0 !== null ? `${days0} days ${days0 >= 31 ? ">=" : "<"} 31` : "Awaiting current-year days.",
      authorityCitation: "26 U.S.C. 7701(b)(3)(A)(i)",
      authorityUrl: `${US_CODE_26_BASE}/7701`,
    },
    {
      id: "spt-183-weighted",
      label: "183-day three-year weighted formula (26 U.S.C. 7701(b)(3)(A)(ii))",
      ruleText: "Formula: (current year x 1) + (prior year x 1/3) + (two years prior x 1/6) >= 183.",
      status:
        isExemptVisa === true
          ? "fail"
          : weighted === null
            ? "unknown"
            : weighted >= 183
              ? "pass"
              : "fail",
      calculation:
        weighted !== null
          ? `${days0} + (${days1}/3) + (${days2}/6) = ${weighted} ${weighted >= 183 ? ">=" : "<"} 183`
          : "Awaiting day counts.",
      authorityCitation: "26 U.S.C. 7701(b)(3)(A)(ii)",
      authorityUrl: IRS_SPT_URL,
    },
  ];

  const exceptionsChecked: RuleExceptionCheck[] = [
    {
      id: "spt-closer-connection",
      label: "Closer Connection Exception (Form 8840)",
      status: weighted !== null && weighted >= 183 && (days0 ?? 0) < 183 ? "check_needed" : "not_applicable",
      detail:
        "If present fewer than 183 days in the current year (even if weighted >= 183), Form 8840 may preserve nonresident status if a tax home and closer connection exist in a foreign country.",
      authorityCitation: "26 U.S.C. 7701(b)(3)(B)",
    },
    {
      id: "spt-fica-refund",
      label: "F-1/J-1 FICA tax withheld in error (Form 843 + Form 8316)",
      status: isExemptVisa === true ? "check_needed" : "not_applicable",
      detail:
        "Exempt F-1/J-1 nonresidents do not owe FICA on authorized student work; ask employer first, otherwise file Form 843 + 8316 (out of VITA scope).",
      authorityCitation: "IRS Pub. 519 Ch. 8",
    },
  ];

  let verdictStatus: RuleVerdictStatus = "needs_facts";
  let headline = "Substantial Presence Test (Form 1040 vs. Form 1040-NR)";
  let summary = "Requires current-year and prior 2-year non-exempt U.S. presence days (plus F/J/M/Q exempt status).";

  if (isExemptVisa === true) {
    verdictStatus = "determined_fail";
    headline = "Nonresident alien for tax purposes (Form 1040-NR + Form 8843)";
    summary =
      "Exempt-individual days on F, J, M, or Q status do not count toward the Substantial Presence Test. File Form 1040-NR (if U.S. income/filing required) and Form 8843.";
  } else if (days0 !== null && weighted !== null) {
    const passesSpt = days0 >= 31 && weighted >= 183;
    verdictStatus = passesSpt ? "determined_pass" : "determined_fail";
    headline = passesSpt
      ? `Meets Substantial Presence Test (${weighted} weighted days -> Form 1040)`
      : `Does not meet Substantial Presence Test (${weighted} weighted days -> Form 1040-NR)`;
    summary = passesSpt
      ? "Taxpayer is treated as a U.S. resident alien (file Form 1040, generally in VITA/TCE scope unless treaty/dual-status applies)."
      : "Taxpayer is a nonresident alien unless a first-year or married election applies (Form 1040-NR requires Foreign Student/Scholar certification).";
  }

  return {
    ruleId: "spt_residency",
    ruleTitle: "Substantial Presence Test (Form 1040 vs. Form 1040-NR)",
    taxYear,
    verdictStatus,
    headline,
    summary,
    calculatorTab: "spt",
    calculatorLabel: "Open 1040 vs 1040-NR residency test",
    factsUsed,
    missingFacts,
    quickFollowUps,
    steps,
    exceptionsChecked,
    parametersUsed: dedupeParams([findParam(params, "filing_threshold_single_under_65", taxYear)]),
    citations: [
      { label: "IRS Substantial Presence Test", url: IRS_SPT_URL },
      { label: "26 U.S.C. 7701(b)(3)", url: `${US_CODE_26_BASE}/7701` },
    ],
  };
}

function evaluateHardshipFpl(
  taxYear: number,
  params: readonly TaxParameterInputRow[],
  facts: StructuredRuleFacts,
  origins: Map<string, "extracted" | "user_input">,
): RuleEvaluationTrace {
  const fpl400_1 = findParam(params, "ptc_income_limit_household_1", taxYear);
  const fpl400_2 = findParam(params, "ptc_income_limit_household_2", taxYear);
  const fpl400_3 = findParam(params, "ptc_income_limit_household_3", taxYear);
  const fpl400_4 = findParam(params, "ptc_income_limit_household_4", taxYear);
  const paramsUsed = dedupeParams([fpl400_1, fpl400_2, fpl400_3, fpl400_4]);

  const rawSize = readNum(facts, "householdSize");
  const householdSize = rawSize !== null ? Math.min(12, Math.max(1, Math.floor(rawSize))) : null;
  const agi = readNum(facts, "agi");
  const regionRaw = String(facts["region"] ?? "contiguous48").trim().toLowerCase();
  const region =
    regionRaw === "alaska" ? "alaska" : regionRaw === "hawaii" ? "hawaii" : "contiguous48";
  const cannotPayLiving = readBool(facts, "cannotPayLiving");
  const expectingRefundWithDebt = readBool(facts, "expectingRefundWithDebt");

  const factsUsed: RuleFactInput[] = [];
  if (householdSize !== null) {
    factsUsed.push({
      key: "householdSize",
      label: "Household size",
      value: `${householdSize}`,
      origin: origins.get("householdSize") ?? "user_input",
    });
  }
  if (agi !== null) {
    factsUsed.push({
      key: "agi",
      label: "Adjusted gross income",
      value: fmtUsd(agi),
      origin: origins.get("agi") ?? "user_input",
    });
  }
  if (cannotPayLiving !== null) {
    factsUsed.push({
      key: "cannotPayLiving",
      label: "Immediate hardship for living costs",
      value: cannotPayLiving ? "Yes" : "No",
      origin: origins.get("cannotPayLiving") ?? "user_input",
    });
  }
  if (expectingRefundWithDebt !== null) {
    factsUsed.push({
      key: "expectingRefundWithDebt",
      label: "Refund expected with prior IRS debt",
      value: expectingRefundWithDebt ? "Yes" : "No",
      origin: origins.get("expectingRefundWithDebt") ?? "user_input",
    });
  }

  const missingFacts: string[] = [];
  const quickFollowUps: string[] = [];
  if (householdSize === null) missingFacts.push("Household size (1 to 12) to look up Federal Poverty Line.");
  if (agi === null) missingFacts.push("Household Adjusted Gross Income (AGI).");
  if (missingFacts.length > 0) {
    quickFollowUps.push("Check 250% FPL hardship for household of 2 with $34,000 AGI and refund offset risk");
  }

  let fpl100: number | null = null;
  if (householdSize !== null && fpl400_1?.valueNumeric && fpl400_2?.valueNumeric && fpl400_3?.valueNumeric && fpl400_4?.valueNumeric) {
    const base4 = [
      fpl400_1.valueNumeric / 4,
      fpl400_2.valueNumeric / 4,
      fpl400_3.valueNumeric / 4,
      fpl400_4.valueNumeric / 4,
    ];
    const perExtra = base4[1]! - base4[0]!;
    const c48 =
      householdSize <= 4
        ? base4[householdSize - 1]!
        : base4[3]! + (householdSize - 4) * perExtra;
    fpl100 = region === "alaska" ? Math.round(c48 * 1.25) : region === "hawaii" ? Math.round(c48 * 1.15) : Math.round(c48);
  } else if (!fpl400_1) {
    missingFacts.push(`Database parameter 'ptc_income_limit_household_1' (FPL anchor) for tax year ${taxYear}.`);
  }

  const fpl250 = fpl100 !== null ? Math.round(fpl100 * 2.5) : null;
  const obrTriggered = expectingRefundWithDebt === true && cannotPayLiving === true;

  const steps: RuleStep[] = [
    {
      id: "hardship-250-fpl",
      label: "250% Federal Poverty Line low-income check (26 U.S.C. 6159(f))",
      ruleText:
        "Households at or below 250% FPL qualify for installment agreement setup fee waivers and low-income Offer in Compromise / LITC assistance.",
      status:
        agi === null || fpl250 === null
          ? "unknown"
          : agi <= fpl250
            ? "pass"
            : "fail",
      calculation:
        agi !== null && fpl250 !== null
          ? `${fmtUsd(agi)} ${agi <= fpl250 ? "<=" : ">"} ${fmtUsd(fpl250)} (250% of ${fmtUsd(fpl100!)} FPL)`
          : "Awaiting household size and AGI (derived from database FPL table).",
      authorityCitation: fpl400_1?.authorityCitation ?? "26 U.S.C. 6159(f)",
      authorityUrl: fpl400_1?.authorityUrl ?? BASE_FPL_URL,
    },
    {
      id: "hardship-obr-gate",
      label: "Pre-file Offset Bypass Refund (OBR) timing rule (H.R. 11373 Sec. 2308)",
      ruleText:
        "If expecting a refund while owing federal tax debt AND unable to pay basic living costs, contact TAS (Form 911 / 877-777-4778) BEFORE the IRS processes the return.",
      status: obrTriggered ? "fail" : expectingRefundWithDebt === false ? "pass" : "unknown",
      calculation: obrTriggered
        ? "Hold e-file / contact TAS first: once IRS offsets the refund, OBR is no longer available."
        : expectingRefundWithDebt === false
          ? "No refund offset reported."
          : "Check if taxpayer expects a refund alongside prior IRS tax debt.",
      authorityCitation: "Taxpayer Advocate Service OBR; H.R. 11373 Sec. 2308",
      authorityUrl: "https://www.taxpayeradvocate.irs.gov/",
    },
  ];

  const exceptionsChecked: RuleExceptionCheck[] = [
    {
      id: "cnc-status",
      label: "Currently Not Collectible (CNC) hardship pause & 6-year unfiled rule",
      status: cannotPayLiving === true ? "applies" : "check_needed",
      detail:
        "Under Policy Statement 5-133, the IRS generally asks only for the last 6 years of unfiled returns to establish CNC or payment plans unless fraud or large liabilities exist.",
      authorityCitation: "IRS Policy Statement 5-133; LITC",
    },
  ];

  let verdictStatus: RuleVerdictStatus = "needs_facts";
  let headline = "250% FPL hardship & Offset Bypass Refund check";
  let summary = "Provide household size and AGI to check low-income fee waivers and pre-file TAS Form 911 hold rules.";

  if (obrTriggered) {
    verdictStatus = "conditional";
    headline = "Hold before filing: Pre-file TAS Form 911 (Offset Bypass Refund) warning";
    summary = `Contact the Taxpayer Advocate Service (877-777-4778) before IRS processing if refund offset causes economic hardship.${
      fpl250 !== null && agi !== null
        ? ` Household is ${agi <= fpl250 ? "at or below" : "above"} 250% FPL (${fmtUsd(fpl250)}).`
        : ""
    }`;
  } else if (agi !== null && fpl250 !== null) {
    const passes = agi <= fpl250;
    verdictStatus = passes ? "determined_pass" : "determined_fail";
    headline = passes
      ? `At or below 250% FPL (${fmtUsd(fpl250)})`
      : `Above 250% FPL (${fmtUsd(fpl250)})`;
    summary = passes
      ? `AGI of ${fmtUsd(agi)} qualifies for IRS installment setup fee waivers and LITC income eligibility (refer at IRS.gov/litc).`
      : `AGI of ${fmtUsd(agi)} exceeds 250% FPL (${fmtUsd(fpl250)}). Standard short-term (180-day) or Form 9465 monthly payment plans still apply.`;
  }

  return {
    ruleId: "hardship_fpl",
    ruleTitle: "250% Federal Poverty Line hardship & Offset Bypass Refund (OBR)",
    taxYear,
    verdictStatus,
    headline,
    summary,
    calculatorTab: "balance-due-hardship",
    calculatorLabel: "Open Hardship (250% FPL) & OBR check",
    factsUsed,
    missingFacts,
    quickFollowUps,
    steps,
    exceptionsChecked,
    parametersUsed: paramsUsed,
    citations: collectCitations(paramsUsed, [{ label: "Low Income Taxpayer Clinics", url: LITC_URL }]),
  };
}

function evaluateTaxCourtPostFiling(
  taxYear: number,
  params: readonly TaxParameterInputRow[],
  facts: StructuredRuleFacts,
  origins: Map<string, "extracted" | "user_input">,
): RuleEvaluationTrace {
  const lateMinParam = findParam(params, "late_filing_penalty_minimum", taxYear);
  const paramsUsed = dedupeParams([lateMinParam]);

  const deficiency = readNum(facts, "deficiencyAmount");
  const hasCreditBan = readBool(facts, "hasCreditBan");
  const creditBanYears = String(facts["creditBanYears"] ?? "").trim();
  const taxpayerAbroad = readBool(facts, "taxpayerAbroad");

  const factsUsed: RuleFactInput[] = [];
  if (deficiency !== null) {
    factsUsed.push({
      key: "deficiencyAmount",
      label: "Disputed tax amount",
      value: fmtUsd(deficiency),
      origin: origins.get("deficiencyAmount") ?? "user_input",
    });
  }
  if (hasCreditBan !== null) {
    factsUsed.push({
      key: "hasCreditBan",
      label: "2- or 10-year credit ban notice",
      value: hasCreditBan ? `Yes${creditBanYears ? ` (${creditBanYears} years)` : ""}` : "No",
      origin: origins.get("hasCreditBan") ?? "user_input",
    });
  }

  const missingFacts: string[] = [];
  const quickFollowUps: string[] = [];
  if (deficiency === null && hasCreditBan === null) {
    missingFacts.push("Disputed tax deficiency dollar amount or whether a 2/10-year credit ban notice was received.");
    quickFollowUps.push("Tax Court S-case threshold for an $18,500 dispute and 2-year EITC credit ban");
  }

  const scaseCap = 100000;
  let scaseStatus: RuleConditionStatus = "unknown";
  let scaseCalc = "Provide disputed tax amount per tax year.";
  if (deficiency !== null) {
    scaseStatus = deficiency <= scaseCap ? "pass" : "fail";
    scaseCalc = `${fmtUsd(deficiency)} ${deficiency <= scaseCap ? "<=" : ">"} ${fmtUsd(scaseCap)} H.R. 11373 S-case cap`;
  }

  const steps: RuleStep[] = [
    {
      id: "tc-scase-cap",
      label: "Tax Court Small Tax Case eligibility (H.R. 11373 Sec. 2312)",
      ruleText:
        "Simplified Tax Court Small Tax Case procedure applies when the disputed amount is $100,000 or less per tax year (raised from $50,000).",
      status: scaseStatus,
      calculation: scaseCalc,
      authorityCitation: "26 U.S.C. 7463; H.R. 11373 Sec. 2312",
      authorityUrl: `${US_CODE_26_BASE}/7463`,
    },
    {
      id: "tc-ban-review",
      label: "2- or 10-year refundable credit ban Tax Court review (H.R. 11373 Sec. 2305(b))",
      ruleText:
        "Taxpayers receiving a 2-year or 10-year EITC/CTC/AOTC ban notice can petition Tax Court for independent review; refer to a Low Income Taxpayer Clinic immediately.",
      status: hasCreditBan === true ? "pass" : hasCreditBan === false ? "not_applicable" as RuleConditionStatus : "unknown",
      calculation:
        hasCreditBan === true
          ? `${creditBanYears === "10" ? "10-year" : "2-year"} credit ban flagged for immediate LITC / Tax Court petition review before notice deadline.`
          : "Verify whether CP79 / exam notice asserts IRC 32(k) or 24(g) ban.",
      authorityCitation: "H.R. 11373 Sec. 2305(b); 26 U.S.C. 32(k)",
      authorityUrl: LITC_URL,
    },
  ];
  // normalize status if "not_applicable" got placed above
  if (steps[1] && (steps[1].status as string) === "not_applicable") {
    steps[1].status = "pass";
  }

  const exceptionsChecked: RuleExceptionCheck[] = [
    {
      id: "tc-90-150-day",
      label: "Statutory Notice of Deficiency petition deadline (26 U.S.C. 6213(a))",
      status: "check_needed",
      detail:
        taxpayerAbroad === true
          ? "150 calendar days from the notice date when addressed outside the United States (never miss this deadline; Tax Court is strict)."
          : "90 calendar days from the date on the CP3219A / 90-day notice (150 days if addressed outside the U.S.).",
      authorityCitation: "26 U.S.C. 6213(a)",
    },
    {
      id: "late-filing-min",
      label: "Late-filing minimum penalty (>60 days late)",
      status: lateMinParam ? "applies" : "check_needed",
      detail: lateMinParam
        ? `For tax year ${taxYear}, minimum penalty when more than 60 days late is ${lateMinParam.valueText} or 100% of tax owed, whichever is smaller.`
        : "IRC 6651(a) minimum penalty applies if return is more than 60 days past due.",
      authorityCitation: lateMinParam?.authorityCitation ?? "26 U.S.C. 6651(a)",
    },
  ];

  let verdictStatus: RuleVerdictStatus = "conditional";
  let headline = "Post-filing IRS notice & Tax Court flags";
  let summary = "VITA/TCE volunteers do not represent taxpayers in Tax Court. Use these thresholds to warm-handoff to a free Low Income Taxpayer Clinic (IRS.gov/litc).";

  if (deficiency !== null) {
    verdictStatus = deficiency <= scaseCap ? "determined_pass" : "conditional";
    headline =
      deficiency <= scaseCap
        ? `Qualifies for Tax Court Small Tax Case procedure (${fmtUsd(deficiency)} <= $100,000)`
        : `Exceeds Small Tax Case $100,000 limit (regular Tax Court case)`;
    summary = `${
      hasCreditBan ? "Include the 2/10-year credit ban challenge in the LITC warm handoff packet before the notice deadline. " : ""
    }Refer to a Low Income Taxpayer Clinic at IRS.gov/litc.`;
  } else if (hasCreditBan === true) {
    verdictStatus = "determined_pass";
    headline = "Refundable credit ban eligible for Tax Court review; refer to LITC";
    summary =
      "Under H.R. 11373 Sec. 2305(b), a 2-year or 10-year EITC/CTC/AOTC ban can be challenged in Tax Court. Watch the 90/150-day notice deadline.";
  }

  return {
    ruleId: "tax_court_post_filing",
    ruleTitle: "Post-filing IRS letters, credit bans & Tax Court S-case threshold",
    taxYear,
    verdictStatus,
    headline,
    summary,
    calculatorTab: "post-filing-flags",
    calculatorLabel: "Open IRS letter dates & Tax Court check",
    factsUsed,
    missingFacts,
    quickFollowUps,
    steps,
    exceptionsChecked,
    parametersUsed: paramsUsed,
    citations: collectCitations(paramsUsed, [{ label: "IRS Low Income Taxpayer Clinics", url: LITC_URL }]),
  };
}

export function evaluateNeurosymbolicRuleById(
  ruleId: RuleId,
  taxYear: number,
  params: readonly TaxParameterInputRow[],
  facts: StructuredRuleFacts,
  origins: Map<string, "extracted" | "user_input"> = new Map(),
): RuleEvaluationTrace {
  switch (ruleId) {
    case "vita_scope":
      return evaluateVitaScope(taxYear, params, facts, origins);
    case "standard_deduction":
      return evaluateStandardDeduction(taxYear, params, facts, origins);
    case "eitc":
      return evaluateEitc(taxYear, params, facts, origins);
    case "ctc":
      return evaluateCtc(taxYear, params, facts, origins);
    case "social_security":
      return evaluateSocialSecurity(taxYear, params, facts, origins);
    case "spt_residency":
      return evaluateSptResidency(taxYear, params, facts, origins);
    case "hardship_fpl":
      return evaluateHardshipFpl(taxYear, params, facts, origins);
    case "tax_court_post_filing":
      return evaluateTaxCourtPostFiling(taxYear, params, facts, origins);
    default:
      return evaluateExtendedRuleById(ruleId, taxYear, params, facts, origins);
  }
}

/**
 * Parses natural-language volunteer questions for deterministic rule intent and
 * numeric / status facts, ensuring zero fabricated numbers and instant RuleTrace
 * emission alongside RAG retrieval.
 */
export function detectRuleAndFactsFromQuestion(question: string): {
  ruleId: RuleId | null;
  facts: StructuredRuleFacts;
  origins: Map<string, "extracted" | "user_input">;
} {
  const lower = question.toLowerCase();
  const facts: StructuredRuleFacts = {};
  const origins = new Map<string, "extracted" | "user_input">();

  const setFact = (key: string, value: string | number | boolean) => {
    facts[key] = value;
    origins.set(key, "extracted");
  };

  // Filing status detection
  if (/\b(?:married\s+filing\s+jointly|mfj|joint\s+return)\b/i.test(lower)) {
    setFact("filingStatus", "mfj");
  } else if (/\b(?:married\s+filing\s+separately|mfs|separate\s+return)\b/i.test(lower)) {
    setFact("filingStatus", "mfs");
  } else if (/\b(?:head\s+of\s+household|hoh)\b/i.test(lower)) {
    setFact("filingStatus", "hoh");
  } else if (/\b(?:qualifying\s+surviving\s+spouse|qss|widow|widower)\b/i.test(lower)) {
    setFact("filingStatus", "qss");
  } else if (/\b(?:single|unmarried)\b/i.test(lower)) {
    setFact("filingStatus", "single");
  }

  // Dollar amount extraction near labeled context
  const agiMatch = lower.match(
    /(?:\$|usd\s*)?(\d{1,3}(?:,\d{3})+|\d{4,6})\s*(?:agi|adjusted\s+gross\s+income|income|earning|wages|salary)/i,
  ) ?? lower.match(/(?:agi|income|earn(?:s|ing)?|makes?)\s{0,16}(?:(?:of|is|=|about)\s{0,16})?\$?(\d{1,3}(?:,\d{3})+|\d{4,6})/i);
  if (agiMatch?.[1]) {
    const val = Number(agiMatch[1].replace(/,/g, ""));
    if (Number.isFinite(val)) {
      setFact("agi", val);
      setFact("earnedIncome", val);
      setFact("magi", val);
    }
  }

  const invMatch = lower.match(
    /(?:\$?(\d{1,3}(?:,\d{3})+|\d{2,6}))\s*(?:in\s+)?(?:investment|interest|dividend)\s*(?:income)?/i,
  );
  if (invMatch?.[1]) {
    const val = Number(invMatch[1].replace(/,/g, ""));
    if (Number.isFinite(val)) setFact("investmentIncome", val);
  }

  const ssMatch = lower.match(
    /\$?(\d{1,3}(?:,\d{3})+|\d{3,6})\s*(?:in\s+)?(?:social\s+security|ssa-1099|benefits)/i,
  );
  if (ssMatch?.[1]) {
    const val = Number(ssMatch[1].replace(/,/g, ""));
    if (Number.isFinite(val)) setFact("socialSecurityBenefits", val);
  }

  const otherIncMatch = lower.match(
    /\$?(\d{1,3}(?:,\d{3})+|\d{3,6})\s*(?:in\s+)?(?:pension|other\s+income|ira|wages)/i,
  );
  if (otherIncMatch?.[1]) {
    const val = Number(otherIncMatch[1].replace(/,/g, ""));
    if (Number.isFinite(val)) setFact("otherIncome", val);
  }

  const expMatch = lower.match(
    /\$?(\d{1,3}(?:,\d{3})+|\d{3,6})\s*(?:in\s+)?(?:schedule\s+c\s+)?expenses/i,
  );
  if (expMatch?.[1]) {
    const val = Number(expMatch[1].replace(/,/g, ""));
    if (Number.isFinite(val)) setFact("scheduleCExpenses", val);
  }

  const dispMatch = lower.match(
    /\$?(\d{1,3}(?:,\d{3})+|\d{3,6})\s*(?:dispute|disputed|deficiency|tax\s+bill)/i,
  );
  if (dispMatch?.[1]) {
    const val = Number(dispMatch[1].replace(/,/g, ""));
    if (Number.isFinite(val)) setFact("deficiencyAmount", val);
  }

  const childMatch = lower.match(/\b(no|zero|0|one|1|two|2|three|3|four|4)\s+(?:qualifying\s+)?(?:child|children|kid|kids)\b/i);
  if (childMatch?.[1]) {
    const map: Record<string, number> = { no: 0, zero: 0, one: 1, two: 2, three: 3, four: 4 };
    const count = map[childMatch[1].toLowerCase()] ?? Number(childMatch[1]);
    if (Number.isFinite(count)) {
      setFact("qualifyingChildren", count);
      setFact("qualifyingChildrenUnder17", count);
    }
  }

  const hhMatch = lower.match(/\bhousehold\s+(?:size\s+)?(?:of\s+)?(\d{1,2})\b/i);
  if (hhMatch?.[1]) {
    setFact("householdSize", Number(hhMatch[1]));
  }

  if (/\b(?:65\s*\+|65\s+or\s+older|both\s+65|over\s+65|age\s+6[5-9]|age\s+[7-9]\d)\b/i.test(lower)) {
    setFact("age", 66);
    if (/\bboth\b/i.test(lower)) setFact("spouseAge", 66);
  }
  if (/\bdependent\b/i.test(lower) && /\b(?:claimed\s+as|someone\s+else)\b/i.test(lower)) {
    setFact("isDependent", true);
  }
  if (/\bnet\s+loss\b/i.test(lower)) {
    setFact("hasNetLoss", true);
  }
  if (/\bblind\b/i.test(lower)) {
    setFact("isBlind", true);
  }
  if (/\bitin\b/i.test(lower) && !/\bssn\b/i.test(lower)) {
    setFact("hasValidSsn", false);
    setFact("childHasWorkSsn", false);
  } else if (/\bwork[- ]valid\s+ssn|valid\s+ssn\b/i.test(lower)) {
    setFact("hasValidSsn", true);
    setFact("filerOrSpouseHasWorkSsn", true);
    setFact("childHasWorkSsn", true);
  }
  if (/\blived\s+together\b/i.test(lower)) {
    setFact("mfsLivedTogether", true);
  }
  if (/\blived\s+apart\b/i.test(lower)) {
    setFact("mfsLivedApart", true);
  }
  if (/\bf-?1\b|\bj-?1\b|\bm-?1\b|\bq-?1\b|\bexempt\s+(?:student|visa|individual)\b/i.test(lower)) {
    setFact("isExemptVisa", true);
  }
  if (/\boffset\s+bypass|form\s*911|\bhardship\b|250%\s*fpl/i.test(lower)) {
    setFact("cannotPayLiving", true);
    if (/\boffset|refund\b/i.test(lower)) setFact("expectingRefundWithDebt", true);
  }
  if (/\b(?:2|10)[- ]year\s+(?:credit\s+)?ban\b/i.test(lower)) {
    setFact("hasCreditBan", true);
    if (/10[- ]year/i.test(lower)) setFact("creditBanYears", "10");
    else setFact("creditBanYears", "2");
  }

  // Day counts for SPT
  const daysMatches = [...lower.matchAll(/(\d{1,3})\s+days\b/g)].map((m) => Number(m[1]));
  if (daysMatches.length >= 1) setFact("daysCurrentYear", daysMatches[0]!);
  if (daysMatches.length >= 2) setFact("daysPriorYear1", daysMatches[1]!);
  if (daysMatches.length >= 3) setFact("daysPriorYear2", daysMatches[2]!);

  // Rule routing precedence (existing 8 core rules + 10 extended tool-parity rules)
  let ruleId: RuleId | null = null;
  if (/\b(?:tax\s+court|s-case|small\s+tax\s+case|credit\s+ban|deficiency|notice\s+deadline)\b/i.test(lower)) {
    ruleId = "tax_court_post_filing";
  } else if (/\b(?:250%\s*fpl|poverty\s+line|offset\s+bypass|obr|form\s*911|hardship)\b/i.test(lower)) {
    ruleId = "hardship_fpl";
  } else if (/\b(?:substantial\s+presence|183[- ]day|1040-nr|form\s*8843|nonresident\s+alien)\b/i.test(lower)) {
    ruleId = "spt_residency";
  } else if (/\b(?:social\s+security|ssa-1099|provisional\s+income)\b/i.test(lower) && !/\bfica\b/i.test(lower)) {
    ruleId = "social_security";
  } else if (/\b(?:eitc|earned\s+income\s+(?:tax\s+)?credit)\b/i.test(lower)) {
    ruleId = "eitc";
  } else if (/\b(?:child\s+tax\s+credit|\bctc\b|\bactc\b|other\s+dependents)\b/i.test(lower)) {
    ruleId = "ctc";
  } else if (/\b(?:standard\s+deduction|senior\s+deduction)\b/i.test(lower)) {
    ruleId = "standard_deduction";
  } else if (/\b(?:vita\s+(?:income|scope|limit)|free\s+file|schedule\s+c\s+(?:limit|expense|scope))\b/i.test(lower)) {
    ruleId = "vita_scope";
  } else {
    ruleId = detectExtendedRuleFromQuestion(lower);
  }

  return { ruleId, facts, origins };
}

export function evaluateQuestionWithNeurosymbolicRules(
  question: string,
  taxYear: number,
  params: readonly TaxParameterInputRow[],
): RuleEvaluationTrace | null {
  const { ruleId, facts, origins } = detectRuleAndFactsFromQuestion(question);
  if (!ruleId) return null;
  return evaluateNeurosymbolicRuleById(ruleId, taxYear, params, facts, origins);
}
