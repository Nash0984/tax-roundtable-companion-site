export type YesNo = "yes" | "no";
export type JointReturnAnswer = "no" | "refund-only" | "yes";
export type ChildAgeAnswer = "under-17" | "17-or-18" | "student-under-24" | "disabled" | "no";
export type RelativeSupportAnswer = "yes" | "multiple-support" | "no";

export interface DependentLimits {
  taxYear: number;
  qualifyingRelativeGrossIncomeLimit: number;
  childTaxCreditMax?: number;
  creditForOtherDependentsMax?: number;
}

export interface DependentAnswers {
  canFilerBeClaimed: YesNo | null;
  personFiledJointReturn: JointReturnAnswer | null;
  personCitizenOrResident: YesNo | null;
  meetsChildRelationship: YesNo | null;
  meetsChildAge: ChildAgeAnswer | null;
  livedWithFilerOverHalfYear: YesNo | null;
  childProvidedOwnSupport: YesNo | null;
  multiplePeopleCanClaimChild: YesNo | null;
  isQualifyingChildOfAnother: YesNo | null;
  meetsRelativeOrHousehold: YesNo | null;
  grossIncome: number | null;
  filerProvidedOverHalfSupport: RelativeSupportAnswer | null;
}

export interface DependentResult {
  status: "qualifying-child" | "qualifying-relative" | "needs-tie-breaker" | "not-dependent";
  headline: string;
  summary: string;
  creditNote: string;
  notes: string[];
}

export const EMPTY_DEPENDENT_ANSWERS: DependentAnswers = {
  canFilerBeClaimed: null,
  personFiledJointReturn: null,
  personCitizenOrResident: null,
  meetsChildRelationship: null,
  meetsChildAge: null,
  livedWithFilerOverHalfYear: null,
  childProvidedOwnSupport: null,
  multiplePeopleCanClaimChild: null,
  isQualifyingChildOfAnother: null,
  meetsRelativeOrHousehold: null,
  grossIncome: null,
  filerProvidedOverHalfSupport: null,
};

const formatDollars = (value: number) => `$${Math.round(value).toLocaleString("en-US")}`;

export function prerequisitesPassed(answers: DependentAnswers): boolean {
  return (
    answers.canFilerBeClaimed === "no" &&
    (answers.personFiledJointReturn === "no" || answers.personFiledJointReturn === "refund-only") &&
    answers.personCitizenOrResident === "yes"
  );
}

export function isQualifyingChildRuledOut(answers: DependentAnswers): boolean {
  return (
    answers.meetsChildRelationship === "no" ||
    answers.meetsChildAge === "no" ||
    answers.livedWithFilerOverHalfYear === "no" ||
    answers.childProvidedOwnSupport === "yes"
  );
}

/**
 * Evaluates Pub. 4012 Tab C Qualifying Child and Qualifying Relative tests.
 * Dollar thresholds must come from PostgreSQL (`useSiteFigures()`) — never hardcoded.
 */
export function evaluateDependent(
  answers: DependentAnswers,
  limits: DependentLimits,
): DependentResult | null {
  if (answers.canFilerBeClaimed === "yes") {
    return {
      status: "not-dependent",
      headline: "Cannot claim dependents",
      summary: "Someone who can be claimed as a dependent cannot claim any dependents.",
      creditNote: "",
      notes: [],
    };
  }

  if (answers.personFiledJointReturn === "yes") {
    return {
      status: "not-dependent",
      headline: "Not a dependent (joint return test)",
      summary:
        "A married person filing a joint return cannot be claimed as a dependent unless they filed only to claim a refund of withheld or estimated tax.",
      creditNote: "",
      notes: [],
    };
  }

  if (answers.personCitizenOrResident === "no") {
    return {
      status: "not-dependent",
      headline: "Not a dependent (citizenship or residency test)",
      summary:
        "A dependent must be a U.S. citizen, U.S. resident alien, U.S. national, or resident of Canada or Mexico.",
      creditNote: "",
      notes: [],
    };
  }

  if (!prerequisitesPassed(answers)) {
    return null;
  }

  const divorcedParentNote =
    answers.meetsChildRelationship === "yes" && answers.livedWithFilerOverHalfYear === "no"
      ? "If the parents are divorced, legally separated, or lived apart all of the last 6 months, check the special rule for a noncustodial parent with Form 8332."
      : null;

  if (answers.meetsChildRelationship === "yes" && !isQualifyingChildRuledOut(answers)) {
    if (
      answers.meetsChildAge === null ||
      answers.livedWithFilerOverHalfYear === null ||
      answers.childProvidedOwnSupport === null ||
      answers.multiplePeopleCanClaimChild === null
    ) {
      return null;
    }

    const notes: string[] = [];
    if (answers.meetsChildAge !== "disabled") {
      notes.push(
        "Confirm the child is younger than the filer (or either spouse on a joint return).",
      );
    }

    const creditNote =
      answers.meetsChildAge === "under-17"
        ? `Possible Child Tax Credit${limits.childTaxCreditMax ? ` (up to ${formatDollars(limits.childTaxCreditMax)})` : ""}: the child must have a Social Security number valid for employment issued by the return due date (including extensions). Check the Refundable credits check for current rules.`
        : `Not under 17 for the Child Tax Credit, but may qualify for the Credit for Other Dependents${limits.creditForOtherDependentsMax ? ` (up to ${formatDollars(limits.creditForOtherDependentsMax)})` : ""} with an SSN, ITIN, or ATIN.`;

    if (answers.multiplePeopleCanClaimChild === "yes") {
      notes.push(
        "Pub. 4012 Tab C tie-breaker order: (1) parent beats non-parent, (2) between parents, whoever the child lived with longer (or higher AGI if equal), (3) if no parent can claim, highest AGI.",
      );
      return {
        status: "needs-tie-breaker",
        headline: "Check tie-breaker rules (qualifying child)",
        summary:
          "This person meets the qualifying child tests, but more than one person can claim them. Apply the IRS tie-breaker rules before claiming.",
        creditNote,
        notes,
      };
    }

    return {
      status: "qualifying-child",
      headline: "Qualifying child",
      summary:
        "This person meets the relationship, age, residency, and support tests to be claimed as a qualifying child.",
      creditNote,
      notes,
    };
  }

  if (!isQualifyingChildRuledOut(answers)) {
    return null;
  }

  const baseNotes = divorcedParentNote ? [divorcedParentNote] : [];

  if (answers.isQualifyingChildOfAnother === "yes") {
    return {
      status: "not-dependent",
      headline: "Not a qualifying relative",
      summary:
        "Someone who is a qualifying child of another taxpayer cannot be claimed as a qualifying relative.",
      creditNote: "",
      notes: baseNotes,
    };
  }

  if (answers.meetsRelativeOrHousehold === "no") {
    return {
      status: "not-dependent",
      headline: "Not a qualifying relative",
      summary:
        "A qualifying relative must either be a listed relative or live with the filer as a member of the household all year (not violating local law).",
      creditNote: "",
      notes: baseNotes,
    };
  }

  if (
    answers.grossIncome !== null &&
    answers.grossIncome >= limits.qualifyingRelativeGrossIncomeLimit
  ) {
    return {
      status: "not-dependent",
      headline: "Not a qualifying relative (gross income test)",
      summary: `For tax year ${limits.taxYear}, a qualifying relative's gross income must be less than ${formatDollars(limits.qualifyingRelativeGrossIncomeLimit)} (strictly less than, not equal to).`,
      creditNote: "",
      notes: baseNotes,
    };
  }

  if (answers.filerProvidedOverHalfSupport === "no") {
    return {
      status: "not-dependent",
      headline: "Not a qualifying relative (support test)",
      summary:
        "The filer must provide more than half of the person's total support for the year (unless covered by a multiple support agreement on Form 2120).",
      creditNote: "",
      notes: baseNotes,
    };
  }

  if (
    answers.isQualifyingChildOfAnother === null ||
    answers.meetsRelativeOrHousehold === null ||
    answers.grossIncome === null ||
    answers.filerProvidedOverHalfSupport === null
  ) {
    return null;
  }

  const notes = [...baseNotes];
  if (answers.filerProvidedOverHalfSupport === "multiple-support") {
    notes.push(
      "Multiple support agreement: attach Form 2120 signed by the other eligible contributors (each must have paid more than 10% of support).",
    );
  }
  notes.push(
    "A non-relative who only qualifies by living in the household all year does not qualify the filer for Head of Household.",
  );

  return {
    status: "qualifying-relative",
    headline: "Qualifying relative",
    summary: `All four qualifying relative tests pass for tax year ${limits.taxYear} (gross income under ${formatDollars(limits.qualifyingRelativeGrossIncomeLimit)}).`,
    creditNote: `May qualify for the Credit for Other Dependents${limits.creditForOtherDependentsMax ? ` (up to ${formatDollars(limits.creditForOtherDependentsMax)})` : ""} with an SSN, ITIN, or ATIN (not the Child Tax Credit or EITC).`,
    notes,
  };
}
