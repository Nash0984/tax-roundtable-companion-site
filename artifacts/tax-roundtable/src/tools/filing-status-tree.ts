export type YesNo = "yes" | "no";

export interface FilingStatusInput {
  marriedAtYearEnd: YesNo | null;
  spouseDiedInPrior2Years: YesNo | null;
  hasQualifyingChildDependentForQss: YesNo | null;
  paidOverHalfHomeCost: YesNo | null;
  fileJointly: YesNo | null;
  livedApartLast6Months: YesNo | null;
  spouseIsNonresidentAlien: YesNo | null;
  hasHohQualifyingPerson: YesNo | null;
}

export const EMPTY_FILING_STATUS_INPUT: FilingStatusInput = {
  marriedAtYearEnd: null,
  spouseDiedInPrior2Years: null,
  hasQualifyingChildDependentForQss: null,
  paidOverHalfHomeCost: null,
  fileJointly: null,
  livedApartLast6Months: null,
  spouseIsNonresidentAlien: null,
  hasHohQualifyingPerson: null,
};

export interface FilingStatusResult {
  status:
    | "Single"
    | "Married Filing Jointly"
    | "Married Filing Separately"
    | "Head of Household"
    | "Qualifying Surviving Spouse";
  reason: string;
  notes: string[];
  workpaperNote: string;
}

function buildResult(
  status: FilingStatusResult["status"],
  reason: string,
  notes: string[],
): FilingStatusResult {
  return {
    status,
    reason,
    notes,
    workpaperNote: [
      `Filing Status Decision Tree (zero PII): ${status}`,
      reason,
      ...notes.map((n) => `- ${n}`),
      "Source: IRS Pub. 4012 Tab B; IRS Pub. 501",
    ].join("\n"),
  };
}

export function determineFilingStatus(input: FilingStatusInput): FilingStatusResult | null {
  if (!input.marriedAtYearEnd) return null;

  if (input.marriedAtYearEnd === "yes") {
    if (!input.fileJointly) return null;
    if (input.fileJointly === "yes") {
      return buildResult(
        "Married Filing Jointly",
        "Married on the last day of the tax year (or spouse died during the tax year and filer did not remarry) and both spouses choose to file jointly.",
        [
          "Both spouses must sign the return and are jointly responsible for the tax.",
          "Check /prwora/ rules separately if either spouse uses an ITIN or has limited work authorization.",
        ],
      );
    }

    if (!input.livedApartLast6Months || !input.spouseIsNonresidentAlien) return null;

    if (
      (input.livedApartLast6Months === "yes" || input.spouseIsNonresidentAlien === "yes") &&
      !input.hasHohQualifyingPerson
    ) {
      return null;
    }
    if (
      (input.livedApartLast6Months === "yes" || input.spouseIsNonresidentAlien === "yes") &&
      input.hasHohQualifyingPerson === "yes" &&
      !input.paidOverHalfHomeCost
    ) {
      return null;
    }

    if (
      input.livedApartLast6Months === "yes" &&
      input.hasHohQualifyingPerson === "yes" &&
      input.paidOverHalfHomeCost === "yes"
    ) {
      return buildResult(
        "Head of Household",
        "Married filing separately, but considered unmarried because spouses lived apart for the last 6 months and the filer paid more than half the home cost for a qualifying child.",
        [
          "The qualifying person must be the filer's child, stepchild, or foster child (not a parent or sibling) and live in the home over half the year.",
          "Document residency and support answers on Form 13614-C per Pub. 4012 (paid-preparer Form 8867 does not apply to VITA/TCE volunteers).",
        ],
      );
    }

    if (
      input.spouseIsNonresidentAlien === "yes" &&
      input.hasHohQualifyingPerson === "yes" &&
      input.paidOverHalfHomeCost === "yes"
    ) {
      return buildResult(
        "Head of Household",
        "Considered unmarried for Head of Household because the spouse was a nonresident alien at any time during the year and the filer chooses not to treat the spouse as a resident.",
        [
          "A qualifying person other than the nonresident alien spouse is required.",
          "Confirm whether the spouse can or should elect to file jointly before choosing HOH.",
        ],
      );
    }

    return buildResult(
      "Married Filing Separately",
      "Married on the last day of the tax year, not filing jointly, and does not meet a considered-unmarried exception for Head of Household.",
      [
        "EITC and education credits (Form 8863) are generally not allowed on a Married Filing Separately return.",
        "If one spouse itemizes deductions, the other spouse must also itemize (standard deduction is $0).",
        "If both spouses lived together at any time, the Social Security taxability base amount is $0.",
      ],
    );
  }

  // Unmarried at year-end
  if (!input.spouseDiedInPrior2Years) return null;
  if (input.spouseDiedInPrior2Years === "yes") {
    if (!input.hasQualifyingChildDependentForQss) return null;
    if (input.hasQualifyingChildDependentForQss === "yes") {
      if (!input.paidOverHalfHomeCost) return null;
      if (input.paidOverHalfHomeCost === "yes") {
        return buildResult(
          "Qualifying Surviving Spouse",
          "Spouse died in one of the prior 2 tax years, filer did not remarry, has a qualifying child or stepchild living at home all year, and paid over half the cost of keeping up the home.",
          [
            "Uses the same standard deduction and tax brackets as Married Filing Jointly.",
            "In the year of death itself, the surviving spouse normally files Married Filing Jointly.",
          ],
        );
      }
    }
  }

  if (!input.hasHohQualifyingPerson) return null;
  if (input.hasHohQualifyingPerson === "yes") {
    if (!input.paidOverHalfHomeCost) return null;
    if (input.paidOverHalfHomeCost === "yes") {
      return buildResult(
        "Head of Household",
        "Unmarried at year-end, paid more than half the cost of keeping up a home, and has a qualifying person.",
        [
          "A qualifying parent does not have to live in your home if you paid over half the cost of their main home.",
          "Document residency and support answers on Form 13614-C per Pub. 4012 (paid-preparer Form 8867 does not apply to VITA/TCE volunteers).",
        ],
      );
    }
  }

  return buildResult(
    "Single",
    "Unmarried on the last day of the tax year and does not meet the requirements for Qualifying Surviving Spouse or Head of Household.",
    [
      "Confirm whether someone else can claim the filer as a dependent.",
    ],
  );
}
