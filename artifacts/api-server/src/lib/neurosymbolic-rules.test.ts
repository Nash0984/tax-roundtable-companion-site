import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  evaluateNeurosymbolicRuleById,
  evaluateQuestionWithNeurosymbolicRules,
  RULE_CATALOG,
  type TaxParameterInputRow,
} from "./neurosymbolic-rules";

function param(
  parameterKey: string,
  taxYear: number,
  valueNumeric: number | null,
  valueText: string,
  label = parameterKey,
): TaxParameterInputRow {
  return {
    parameterKey,
    label,
    jurisdiction: "US-FED",
    taxYear,
    effectiveFrom: `${taxYear}-01-01`,
    effectiveTo: `${taxYear}-12-31`,
    valueType: valueNumeric !== null ? "currency" : "text",
    valueNumeric,
    valueText,
    unit: "USD",
    authorityCitation: "26 U.S.C. Test; Rev. Proc. 2025-32",
    authorityUrl: "https://www.irs.gov/pub/irs-drop/rp-25-32.pdf",
    verifiedOn: "2027-01-01",
    notes: "",
  };
}

const SAMPLE_PARAMS: TaxParameterInputRow[] = [
  param("vita_general_income_guideline", 2026, 70244, "about $70,244 or less"),
  param("irs_free_file_agi_limit", 2026, 95000, "$95,000 or less"),
  param("vita_schedule_c_expense_limit", 2026, 50000, "$50,000"),
  param("standard_deduction_single_mfs", 2026, 16100, "$16,100"),
  param("standard_deduction_mfj_qss", 2026, 32200, "$32,200"),
  param("standard_deduction_hoh", 2026, 24150, "$24,150"),
  param("standard_deduction_dependent_minimum", 2026, 1350, "$1,350"),
  param("additional_standard_deduction_married", 2026, 1650, "$1,650 per condition"),
  param("additional_standard_deduction_unmarried", 2026, 2050, "$2,050 per condition"),
  param("schedule_1a_senior_max", 2026, 6000, "$6,000"),
  param("eitc_max_0_children", 2026, 664, "$664"),
  param("eitc_max_2_children", 2026, 7316, "$7,316"),
  param("eitc_income_limit_2_children", 2026, 58629, "$58,629"),
  param("eitc_investment_income_limit", 2026, 12200, "$12,200"),
  param("child_tax_credit_max", 2026, 2200, "$2,200"),
  param("additional_child_tax_credit_refundable_max", 2026, 1700, "$1,700"),
  param("credit_for_other_dependents_max", 2026, 500, "$500"),
  param("child_tax_credit_phaseout_single", 2026, 200000, "$200,000"),
  param("child_tax_credit_phaseout_joint", 2026, 400000, "$400,000"),
  param("actc_earned_income_floor", 2026, 2500, "$2,500"),
  param("social_security_base_single", 2026, 25000, "$25,000"),
  param("social_security_base_joint", 2026, 32000, "$32,000"),
  param("social_security_upper_single", 2026, 34000, "$34,000"),
  param("social_security_upper_joint", 2026, 44000, "$44,000"),
  param("ptc_income_limit_household_1", 2026, 62600, "$62,600"),
  param("ptc_income_limit_household_2", 2026, 84600, "$84,600"),
  param("ptc_income_limit_household_3", 2026, 106600, "$106,600"),
  param("ptc_income_limit_household_4", 2026, 128600, "$128,600"),
  param("late_filing_penalty_minimum", 2026, 535, "$535"),
];

describe("Neurosymbolic tax rule engine", () => {
  it("exposes all 18 rule catalog modules with valid calculator tabs and presets", () => {
    assert.equal(RULE_CATALOG.length, 18);
    for (const entry of RULE_CATALOG) {
      assert.ok(entry.presets.length >= 2, `${entry.id} should include volunteer presets`);
      for (const preset of entry.presets) {
        const trace = evaluateNeurosymbolicRuleById(entry.id, 2026, SAMPLE_PARAMS, preset.facts);
        assert.equal(trace.ruleId, entry.id);
        assert.equal(trace.taxYear, 2026);
        assert.ok(trace.steps.length >= 1, `${entry.id} should emit at least one step`);
      }
    }
  });

  it("uses database parameters for standard deduction and flags MFS spouse-itemizing override", () => {
    const mfjSeniors = evaluateNeurosymbolicRuleById("standard_deduction", 2026, SAMPLE_PARAMS, {
      filingStatus: "mfj",
      age: 67,
      spouseAge: 66,
      isBlind: false,
      spouseBlind: false,
      isDependent: false,
      magi: 60000,
    });
    assert.equal(mfjSeniors.verdictStatus, "determined_pass");
    assert.match(mfjSeniors.headline, /\$35,500/);
    assert.match(mfjSeniors.summary, /\$12,000 Schedule 1-A senior deduction/);

    const mfsOverride = evaluateNeurosymbolicRuleById("standard_deduction", 2026, SAMPLE_PARAMS, {
      filingStatus: "mfs",
      age: 40,
      mfsSpouseItemizes: true,
    });
    assert.equal(mfsOverride.verdictStatus, "determined_fail");
    assert.match(mfsOverride.headline, /\$0 standard deduction/);
    assert.equal(
      mfsOverride.exceptionsChecked.find((e) => e.id === "mfs-itemizing-override")?.status,
      "applies",
    );
  });

  it("infers missing facts cleanly when asked an underspecified EITC question", () => {
    const trace = evaluateQuestionWithNeurosymbolicRules(
      "Can my client qualify for EITC with $14,000 investment income?",
      2026,
      SAMPLE_PARAMS,
    );
    assert.ok(trace);
    assert.equal(trace.ruleId, "eitc");
    assert.equal(trace.verdictStatus, "determined_fail");
    assert.match(trace.headline, /Ineligible for EITC/);
    assert.ok(trace.missingFacts.length >= 1);
    assert.ok(trace.quickFollowUps.length >= 1);
  });

  it("applies MFS lived-together $0 Social Security threshold exception", () => {
    const trace = evaluateQuestionWithNeurosymbolicRules(
      "Married filing separately lived together with $8,000 pension and $18,000 Social Security benefits",
      2026,
      SAMPLE_PARAMS,
    );
    assert.ok(trace);
    assert.equal(trace.ruleId, "social_security");
    assert.match(trace.headline, /up to 85% taxable/);
    assert.equal(
      trace.exceptionsChecked.find((e) => e.id === "ss-mfs-override")?.status,
      "applies",
    );
  });

  it("evaluates Substantive Presence Test exempt student exception and weighted day math", () => {
    const exempt = evaluateQuestionWithNeurosymbolicRules(
      "F-1 exempt student Form 1040-NR vs 1040 residency test",
      2026,
      SAMPLE_PARAMS,
    );
    assert.ok(exempt);
    assert.equal(exempt.ruleId, "spt_residency");
    assert.equal(exempt.verdictStatus, "determined_fail");
    assert.match(exempt.headline, /1040-NR/);

    const resident = evaluateQuestionWithNeurosymbolicRules(
      "Substantial presence test: 120 days this year, 150 days last year, 120 days before that",
      2026,
      SAMPLE_PARAMS,
    );
    assert.ok(resident);
    assert.equal(resident.verdictStatus, "determined_pass");
    assert.match(resident.headline, /190 weighted days/);
  });

  it("evaluates 250% FPL hardship and flags pre-file OBR Form 911 warning without hardcoded thresholds", () => {
    const missingDb = evaluateNeurosymbolicRuleById("hardship_fpl", 2030, SAMPLE_PARAMS, {
      householdSize: 2,
      agi: 30000,
    });
    assert.equal(missingDb.verdictStatus, "needs_facts");
    assert.ok(missingDb.missingFacts.some((m) => m.includes("ptc_income_limit_household_1")));

    const withDb = evaluateNeurosymbolicRuleById("hardship_fpl", 2026, SAMPLE_PARAMS, {
      householdSize: 2,
      agi: 34000,
      region: "contiguous48",
      cannotPayLiving: true,
      expectingRefundWithDebt: true,
    });
    assert.equal(withDb.verdictStatus, "conditional");
    assert.match(withDb.headline, /Form 911/);
    assert.ok(withDb.steps[0]!.calculation?.includes("$52,875"));
  });

  it("checks CTC work-SSN vs ITIN ODC fallback and Tax Court S-case cap", () => {
    const ctcItin = evaluateNeurosymbolicRuleById("ctc", 2026, SAMPLE_PARAMS, {
      filingStatus: "hoh",
      qualifyingChildrenUnder17: 2,
      magi: 35000,
      earnedIncome: 35000,
      filerOrSpouseHasWorkSsn: true,
      childHasWorkSsn: false,
    });
    assert.match(ctcItin.headline, /Credit for Other Dependents up to \$1,000/);

    const tc = evaluateQuestionWithNeurosymbolicRules(
      "IRS notice with $18,500 dispute and a 2-year credit ban for Tax Court",
      2026,
      SAMPLE_PARAMS,
    );
    assert.ok(tc);
    assert.equal(tc.ruleId, "tax_court_post_filing");
    assert.equal(tc.verdictStatus, "determined_pass");
    assert.match(tc.headline, /Small Tax Case/);
  });
});
