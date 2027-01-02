import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DSL_TEMPLATES,
  runDeclarativeDsl,
} from "./declarative-rules-dsl";
import {
  evaluateHouseholdGraph,
  extractFactsFromConversation,
} from "./household-fact-graph";
import {
  FEDERAL_LEGAL_AUTHORITIES,
  searchFederalAuthorities,
} from "./legal-authorities";
import { draftTechnicalMemo } from "./memo-drafter";
import type { TaxParameterInputRow } from "./neurosymbolic-rules";
import {
  computeBracketTax,
  computeCapitalGainsAndNiit,
  computeCdcc,
  computeCtcAndOdc,
  computeEducationCredits,
  computeEitcAmount,
  computeHouseholdTaxEstimate,
  computePensionSimplifiedMethod,
  computeSaversCredit,
  computeSchedule1ADeductions,
  computeScheduleCAndSeTax,
  computeTaxableSocialSecurity,
  getFederalOrdinaryBrackets,
} from "./tax-computation-engine";

function makeParam(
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

const TEST_PARAMS: TaxParameterInputRow[] = [
  makeParam("vita_general_income_guideline", 2026, 70244, "about $70,244 or less", "VITA income guideline"),
  makeParam("irs_free_file_agi_limit", 2026, 95000, "$95,000 or less", "IRS Free File AGI limit"),
  makeParam("vita_schedule_c_expense_limit", 2026, 50000, "$50,000", "VITA Schedule C expense limit"),
  makeParam("standard_deduction_single_mfs", 2026, 16100, "$16,100", "Standard deduction (Single/MFS)"),
  makeParam("standard_deduction_mfj_qss", 2026, 32200, "$32,200", "Standard deduction (MFJ/QSS)"),
  makeParam("standard_deduction_hoh", 2026, 24150, "$24,150", "Standard deduction (HoH)"),
  makeParam("standard_deduction_dependent_minimum", 2026, 1350, "$1,350", "Dependent standard deduction min"),
  makeParam("additional_standard_deduction_married", 2026, 1650, "$1,650", "Extra age/blind deduction (married)"),
  makeParam("additional_standard_deduction_unmarried", 2026, 2050, "$2,050", "Extra age/blind deduction (unmarried)"),
  makeParam("schedule_1a_senior_max", 2026, 6000, "$6,000", "Schedule 1-A senior deduction"),
  makeParam("eitc_max_0_children", 2026, 664, "$664", "EITC max (0 children)"),
  makeParam("eitc_income_limit_0_children", 2026, 19540, "$19,540", "EITC income limit (0 children)"),
  makeParam("eitc_income_limit_joint_0_children", 2026, 26790, "$26,790", "EITC joint limit (0 children)"),
  makeParam("eitc_max_1_child", 2026, 4427, "$4,427", "EITC max (1 child)"),
  makeParam("eitc_income_limit_1_child", 2026, 51593, "$51,593", "EITC income limit (1 child)"),
  makeParam("eitc_income_limit_joint_1_child", 2026, 58863, "$58,863", "EITC joint limit (1 child)"),
  makeParam("eitc_max_2_children", 2026, 7316, "$7,316", "EITC max (2 children)"),
  makeParam("eitc_income_limit_2_children", 2026, 58629, "$58,629", "EITC income limit (2 children)"),
  makeParam("eitc_income_limit_joint_2_children", 2026, 65899, "$65,899", "EITC joint limit (2 children)"),
  makeParam("eitc_max_3_plus_children", 2026, 8231, "$8,231", "EITC max (3+ children)"),
  makeParam("eitc_income_limit_3_plus_children", 2026, 62974, "$62,974", "EITC income limit (3+ children)"),
  makeParam("eitc_income_limit_joint_3_plus_children", 2026, 70224, "$70,224", "EITC joint limit (3+ children)"),
  makeParam("eitc_investment_income_limit", 2026, 12200, "$12,200", "EITC investment income cap"),
  makeParam("child_tax_credit_max", 2026, 2200, "$2,200", "Child Tax Credit max"),
  makeParam("additional_child_tax_credit_refundable_max", 2026, 1700, "$1,700", "ACTC refundable max"),
  makeParam("credit_for_other_dependents_max", 2026, 500, "$500", "Credit for Other Dependents"),
  makeParam("child_tax_credit_phaseout_single", 2026, 200000, "$200,000", "CTC phaseout (single)"),
  makeParam("child_tax_credit_phaseout_joint", 2026, 400000, "$400,000", "CTC phaseout (joint)"),
  makeParam("actc_earned_income_floor", 2026, 2500, "$2,500", "ACTC earned income floor"),
  makeParam("social_security_base_single", 2026, 25000, "$25,000", "SS base threshold (single)"),
  makeParam("social_security_upper_single", 2026, 34000, "$34,000", "SS upper threshold (single)"),
  makeParam("social_security_base_joint", 2026, 32000, "$32,000", "SS base threshold (joint)"),
  makeParam("social_security_upper_joint", 2026, 44000, "$44,000", "SS upper threshold (joint)"),
  makeParam("ptc_income_limit_household_1", 2026, 62600, "$62,600", "PTC 400% FPL (1)"),
  makeParam("ptc_income_limit_household_2", 2026, 84600, "$84,600", "PTC 400% FPL (2)"),
  makeParam("ptc_income_limit_household_3", 2026, 106600, "$106,600", "PTC 400% FPL (3)"),
  makeParam("ptc_income_limit_household_4", 2026, 128600, "$128,600", "PTC 400% FPL (4)"),
  makeParam("schedule_1a_tips_max", 2026, 25000, "$25,000", "Schedule 1-A tips max"),
  makeParam("schedule_1a_overtime_max", 2026, 12500, "$12,500", "Schedule 1-A overtime max (single)"),
  makeParam("schedule_1a_overtime_max_joint", 2026, 25000, "$25,000", "Schedule 1-A overtime max (joint)"),
  makeParam("schedule_1a_car_loan_interest_max", 2026, 10000, "$10,000", "Schedule 1-A car loan interest max"),
  makeParam("mileage_business_first_half", 2026, 72.5, "72.5 cents per mile", "Business mileage Jan-Jun"),
  makeParam("mileage_business_second_half", 2026, 72.5, "72.5 cents per mile", "Business mileage Jul-Dec"),
  makeParam("american_opportunity_credit_max", 2026, 2500, "$2,500", "AOTC max"),
  makeParam("american_opportunity_refundable_max", 2026, 1000, "$1,000", "AOTC refundable max"),
  makeParam("lifetime_learning_credit_max", 2026, 2000, "$2,000", "LLC max"),
  makeParam("education_credit_phaseout_single", 2026, null, "$80,000 to $90,000", "Education credit phaseout (single)"),
  makeParam("education_credit_phaseout_joint", 2026, null, "$160,000 to $180,000", "Education credit phaseout (joint)"),
  makeParam("savers_credit_limit_single", 2026, 40250, "$40,250", "Saver's Credit limit (single)"),
  makeParam("savers_credit_limit_hoh", 2026, 60375, "$60,375", "Saver's Credit limit (HoH)"),
  makeParam("savers_credit_limit_joint", 2026, 80500, "$80,500", "Saver's Credit limit (joint)"),
  makeParam("capital_gains_zero_single", 2026, 49450, "$49,450", "0% LTCG ceiling (single)"),
  makeParam("capital_gains_zero_hoh", 2026, 66200, "$66,200", "0% LTCG ceiling (HoH)"),
  makeParam("capital_gains_zero_joint", 2026, 98900, "$98,900", "0% LTCG ceiling (joint)"),
  makeParam("ira_contribution_limit", 2026, 7500, "$7,500", "IRA contribution limit"),
  makeParam("hsa_limit_self", 2026, 4400, "$4,400", "HSA self-only limit"),
  makeParam("qualifying_relative_gross_income_limit", 2026, 5300, "$5,300", "QR gross income limit"),
];

describe("tax-computation-engine", () => {
  it("computes exact Pub. 915 taxable Social Security across 0%, 50%, 85%, and MFS lived-together", () => {
    const tier0 = computeTaxableSocialSecurity(
      { filingStatus: "single", totalSsBenefits: 20000, otherTaxableIncome: 10000, taxExemptInterest: 0, mfsLivedTogether: false },
      TEST_PARAMS,
      2026,
    );
    assert.equal(tier0.tier, "0%");
    assert.equal(tier0.taxableAmount, 0);

    const tier50 = computeTaxableSocialSecurity(
      { filingStatus: "single", totalSsBenefits: 20000, otherTaxableIncome: 20000, taxExemptInterest: 0, mfsLivedTogether: false },
      TEST_PARAMS,
      2026,
    );
    assert.equal(tier50.tier, "up to 50%");
    assert.equal(tier50.taxableAmount, 2500);

    const tier85 = computeTaxableSocialSecurity(
      { filingStatus: "single", totalSsBenefits: 24000, otherTaxableIncome: 40000, taxExemptInterest: 0, mfsLivedTogether: false },
      TEST_PARAMS,
      2026,
    );
    assert.equal(tier85.tier, "up to 85%");
    assert.equal(tier85.taxableAmount, 19800);

    const mfsZeroBase = computeTaxableSocialSecurity(
      { filingStatus: "mfs", totalSsBenefits: 18000, otherTaxableIncome: 8000, taxExemptInterest: 0, mfsLivedTogether: true },
      TEST_PARAMS,
      2026,
    );
    assert.equal(mfsZeroBase.baseAmount, 0);
    assert.equal(mfsZeroBase.tier, "up to 85%");
    assert.equal(mfsZeroBase.taxableAmount, 14450);
  });

  it("computes EITC piecewise payout, investment cap rejection, and MFS separation exception", () => {
    const eligible = computeEitcAmount(
      {
        filingStatus: "hoh",
        qualifyingChildren: 2,
        earnedIncome: 25000,
        agi: 25000,
        investmentIncome: 500,
        hasValidSsn: true,
        mfsLivedApart: null,
        age: 34,
      },
      TEST_PARAMS,
      2026,
    );
    assert.ok(eligible);
    assert.equal(eligible.eligible, true);
    assert.ok((eligible.estimatedCredit ?? 0) > 6500);

    const capped = computeEitcAmount(
      {
        filingStatus: "single",
        qualifyingChildren: 1,
        earnedIncome: 20000,
        agi: 35000,
        investmentIncome: 15000,
        hasValidSsn: true,
        mfsLivedApart: null,
        age: 34,
      },
      TEST_PARAMS,
      2026,
    );
    assert.equal(capped?.eligible, false);
    assert.equal(capped?.estimatedCredit, 0);

    const mfsDenied = computeEitcAmount(
      {
        filingStatus: "mfs",
        qualifyingChildren: 1,
        earnedIncome: 20000,
        agi: 20000,
        investmentIncome: 0,
        hasValidSsn: true,
        mfsLivedApart: false,
        age: 34,
      },
      TEST_PARAMS,
      2026,
    );
    assert.equal(mfsDenied?.eligible, false);

    const mfsException = computeEitcAmount(
      {
        filingStatus: "mfs",
        qualifyingChildren: 1,
        earnedIncome: 20000,
        agi: 20000,
        investmentIncome: 0,
        hasValidSsn: true,
        mfsLivedApart: true,
        age: 34,
      },
      TEST_PARAMS,
      2026,
    );
    assert.equal(mfsException?.eligible, true);
  });

  it("computes CTC/ODC phaseout and Form 1040 bracket tax with Schedule 1-A senior bonus", () => {
    const ctc = computeCtcAndOdc(
      {
        filingStatus: "single",
        qualifyingChildrenUnder17: 2,
        otherDependents: 1,
        magi: 205000,
        earnedIncome: 205000,
        incomeTaxLiability: 40000,
        filerOrSpouseHasWorkSsn: true,
        childHasWorkSsn: true,
      },
      TEST_PARAMS,
      2026,
    );
    assert.ok(ctc);
    assert.equal(ctc.grossCtc, 4400);
    assert.equal(ctc.grossOdc, 500);
    assert.equal(ctc.phaseoutReduction, 250);
    assert.equal(ctc.totalBeforeLiabilityCap, 4650);

    const brackets2026 = getFederalOrdinaryBrackets(2026, "single");
    assert.match(brackets2026.citation, /Rev\. Proc\. 2025-32/);
    const taxResult = computeBracketTax(30000, brackets2026.brackets);
    assert.equal(taxResult.marginalRate, 0.12);
    assert.equal(taxResult.tax, Math.round(12400 * 0.1 + (30000 - 12400) * 0.12));

    const brackets2027 = getFederalOrdinaryBrackets(2027, "single");
    assert.match(brackets2027.citation, /indexed estimate/i);

    const seniorEst = computeHouseholdTaxEstimate(
      {
        taxYear: 2026,
        filingStatus: "mfj",
        age: 68,
        spouseAge: 66,
        otherIncome: 50000,
        socialSecurityBenefits: 30000,
      },
      TEST_PARAMS,
    );
    assert.equal(seniorEst.ready, true);
    assert.equal(seniorEst.schedule1aSeniorDeduction, 12000);
    assert.equal(seniorEst.additionalAgeBlindDeduction, 3300);
    assert.ok((seniorEst.socialSecurity?.taxableAmount ?? 0) > 0);
  });

  it("computes Schedule 1-A, Schedule C/SE, 1099-R Simplified Method, LTCG/NIIT, Education, Saver's, CDCC, ACA cliff, and withholding", () => {
    const s1a = computeSchedule1ADeductions(
      {
        filingStatus: "mfj",
        modifiedAgi: 120000,
        tips: 30000,
        overtimePremium: 20000,
        carLoanInterest: 4500,
        peopleAge65: 2,
      },
      TEST_PARAMS,
      2026,
    );
    assert.equal(s1a.tips, 25000);
    assert.equal(s1a.overtime, 20000);
    assert.equal(s1a.carLoanInterest, 4500);
    assert.equal(s1a.seniors, 12000);
    assert.equal(s1a.total, 61500);

    const sc = computeScheduleCAndSeTax(
      {
        filingStatus: "single",
        grossReceipts: 40000,
        firstHalfMiles: 10000,
        secondHalfMiles: 5000,
        otherExpenses: 2000,
        w2Wages: 0,
      },
      TEST_PARAMS,
      2026,
    );
    assert.equal(sc.totalMileageDeduction, 10875);
    assert.equal(sc.netProfitOrLoss, 27125);
    assert.ok(sc.totalSeTax > 3800);
    assert.equal(sc.inScope, true);

    const pen = computePensionSimplifiedMethod({
      grossDistribution: 24000,
      planCost: 31000,
      previouslyRecovered: 0,
      ageAtStart: 65,
      monthsPaid: 12,
      planType: "single",
      startPeriod: "after-1997",
    });
    assert.equal(pen.tableUsed, "table-1");
    assert.equal(pen.expectedPayments, 260);
    assert.ok(pen.taxFreeThisYear > 1400 && pen.taxFreeThisYear < 1500);
    assert.ok(pen.taxableAmount > 22500);

    const cg = computeCapitalGainsAndNiit(
      {
        filingStatus: "single",
        taxableIncome: 60000,
        preferentialIncome: 20000,
        investmentIncome: 20000,
        magi: 210000,
      },
      TEST_PARAMS,
      2026,
    );
    assert.equal(cg.taxedAt0, 9450);
    assert.equal(cg.taxedAt15, 10550);
    assert.equal(cg.niitTax, 380);

    const edu = computeEducationCredits(
      {
        filingStatus: "single",
        magi: 55000,
        qualifiedExpenses: 4500,
        aotcEligible: true,
        hasWorkValidSsn: true,
      },
      TEST_PARAMS,
      2026,
    );
    assert.equal(edu.aotcTotal, 2500);
    assert.equal(edu.aotcRefundable, 1000);
    assert.equal(edu.recommended, "aotc");

    const savers = computeSaversCredit(
      { filingStatus: "single", agi: 20000, contribution: 2000, isDependent: false, age: 35 },
      TEST_PARAMS,
      2026,
    );
    assert.equal(savers.rate, 0.5);
    assert.equal(savers.nonrefundableCredit, 1000);

    const cdcc = computeCdcc({
      agi: 20000,
      expenses: 4000,
      qualifyingPersons: 2,
      earnedIncome: 30000,
    });
    assert.equal(cdcc.qualifyingExpensesCap, 4000);
    assert.ok(cdcc.nonrefundableCredit > 1000);

    const fullEst = computeHouseholdTaxEstimate(
      {
        taxYear: 2026,
        filingStatus: "single",
        earnedIncome: 65000,
        householdSize: 1,
        annualAptc: 4200,
        federalTaxWithheld: 10000,
      },
      TEST_PARAMS,
    );
    assert.ok(fullEst.acaReconciliation);
    assert.equal(fullEst.acaReconciliation.exceeds400Cliff, true);
    assert.equal(fullEst.excessAptcRepayment, 4200);
    assert.equal(fullEst.totalPayments, 10000);
    assert.ok(fullEst.netTaxOrRefund !== null);
  });
});

describe("household-fact-graph", () => {
  it("persists and overrides structured facts across multi-turn conversation history", () => {
    const extracted = extractFactsFromConversation(
      "Actually their earned income is $35,000 and they have 2 qualifying children.",
      [
        { question: "My client is Head of Household, age 32, with $18,000 wages." },
      ],
      { hasValidSsn: true },
    );
    assert.equal(extracted.facts.filingStatus, "hoh");
    assert.equal(extracted.facts.earnedIncome, 35000);
    assert.equal(extracted.facts.qualifyingChildren, 2);
    assert.equal(extracted.facts.hasValidSsn, true);
  });

  it("cascades taxable Social Security into AGI and evaluates all 18 rules", () => {
    const graph = evaluateHouseholdGraph(2026, TEST_PARAMS, {
      filingStatus: "single",
      age: 67,
      otherIncome: 38000,
      socialSecurityBenefits: 22000,
    });
    assert.equal(graph.ruleTraces.length, 18);
    assert.ok(graph.taxEstimate.ready);
    assert.ok((graph.taxEstimate.socialSecurity?.taxableAmount ?? 0) > 0);
    assert.ok(graph.cascadeEdges.some((e) => e.from === "Social Security benefits"));
    assert.ok(graph.priorityMissingFacts.length > 0);
  });
});

describe("declarative-rules-dsl", () => {
  it("passes inline assertion test suites on all 6 built-in templates using DB params", () => {
    assert.equal(DSL_TEMPLATES.length, 6);
    for (const tpl of DSL_TEMPLATES) {
      const res = runDeclarativeDsl(tpl.source, 2026, TEST_PARAMS, tpl.defaultInputs);
      assert.equal(res.ok, true, `${tpl.id} failed to parse: ${res.errors.map((e) => e.message).join("; ")}`);
      assert.ok(res.testsSummary.total >= 2, `${tpl.id} should include inline tests`);
      assert.equal(
        res.testsSummary.passed,
        res.testsSummary.total,
        `${tpl.id} failed test(s): ${JSON.stringify(res.tests.filter((t) => !t.passed))}`,
      );
    }
  });

  it("propagates three-valued unknown logic and reports syntax errors with line numbers", () => {
    const unknownRes = runDeclarativeDsl(DSL_TEMPLATES[0]!.source, 2026, TEST_PARAMS, {
      earned_income: 30000,
      agi: 30000,
      investment_income: 100,
      is_mfs: false,
      mfs_lived_apart: false,
    });
    assert.equal(unknownRes.ok, true);
    assert.equal(unknownRes.verdict, "unknown");
    assert.ok(unknownRes.missingInputs.includes("has_valid_ssn"));

    const bad = runDeclarativeDsl("rule broken \"Bad\"\nnot a valid statement", 2026, TEST_PARAMS, {});
    assert.equal(bad.ok, false);
    assert.equal(bad.errors[0]?.line, 2);

    const oversized = runDeclarativeDsl("#".repeat(13000), 2026, TEST_PARAMS, {});
    assert.equal(oversized.ok, false);
  });
});

describe("legal-authorities and memo-drafter", () => {
  it("exposes verified HTTPS-only federal authorities sorted by hierarchy with DB joins", () => {
    for (const entry of FEDERAL_LEGAL_AUTHORITIES) {
      assert.ok(entry.url.startsWith("https://"), `Expected HTTPS URL for ${entry.id}`);
    }
    const res = searchFederalAuthorities("eitc", "all", TEST_PARAMS, [
      { publicationLabel: "Pub. 4012", count: 3 },
    ]);
    assert.ok(res.total >= 2);
    assert.equal(res.authorities[0]?.entry.type, "statute");
    assert.ok(res.authorities.some((a) => a.matchingParameters.length > 0));
    assert.match(res.scopeDisclosure, /Does not include proprietary state/i);

    const pubRes = searchFederalAuthorities("4012", "irs_pub", TEST_PARAMS, [
      { publicationLabel: "Pub. 4012, Tab D", count: 2 },
    ]);
    assert.equal(pubRes.authorities[0]?.correctionCount, 2);
  });

  it("drafts a deterministic zero-PII Markdown memo with active corrections and authorities", () => {
    const memo = draftTechnicalMemo({
      issueTitle: "TY 2026 EITC Review",
      noticeCode: "CP3219A",
      focusRuleId: "eitc",
      taxYear: 2026,
      facts: {
        filingStatus: "hoh",
        earnedIncome: 28000,
        qualifyingChildren: 2,
        investmentIncome: 200,
        hasValidSsn: true,
      },
      params: TEST_PARAMS,
      corrections: [
        {
          publication: "Pub. 4012",
          page: "Tab I-2",
          status: "Verified",
          whatToDoInstead: "Use updated investment income cap from DB.",
        },
      ],
    });
    assert.match(memo.markdown, /# TY 2026 EITC Review/);
    assert.match(memo.markdown, /CP3219A/);
    assert.match(memo.markdown, /Active Publication Corrections Flagged/);
    assert.match(memo.markdown, /Zero-PII Attestation/);
    assert.ok(memo.authoritiesCited.length >= 2);
    assert.equal(memo.correctionsFlagged.length, 1);
  });
});
