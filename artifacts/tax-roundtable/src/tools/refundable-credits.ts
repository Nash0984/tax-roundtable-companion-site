// Who can claim each credit, and who can be paid the part above the tax owed.
// SSN rules: 26 U.S.C. 24(h)(7), 25A(g)(1) and 32(m). Married-separate rules: 23(f)(1),
// 25A(g)(6) and 32(d). Status rule for the refunded part: T.D. 10064, 26 CFR 1.23-2,
// 1.24-3, 1.25A-7 and 1.32-4.

export type RefundedPart = "yes" | "no" | "conditions" | "unsettled";
export type CreditFiling = "unmarried" | "joint" | "separate";

export interface CreditPerson {
  /** An SSN valid for employment, issued by the due date of the return. */
  workSsn: boolean;
  status: RefundedPart;
}

export interface CreditAnswers {
  filing: CreditFiling;
  taxpayer: CreditPerson;
  /** Needed for a joint return only. */
  spouse?: CreditPerson;
  /** Married filing separately, lived apart for the last six months, and had the child at home. */
  livedApartWithChild: boolean;
  /** Married filing separately under a written separation agreement or decree and not living together at year-end, with a qualifying child. */
  legallySeparatedWithChild?: boolean;
  /** Married filing separately and paid more than half the cost of keeping up the home (required for Adoption Credit). */
  paidOverHalfHomeCost?: boolean;
}

export type CreditResult = "yes" | "no" | "ask" | "none";

export interface CreditRow {
  credit: string;
  form: string;
  /** Can the credit bring the tax owed down? */
  againstTax: CreditResult;
  /** Can the part above the tax owed be paid out? */
  refunded: CreditResult;
  note: string;
}

export interface StatusCode {
  codes: readonly string[];
  codeFamilies: readonly string[];
}

/** One qualifying spouse is enough on a joint return. */
export function refundedPartStatus({ filing, taxpayer, spouse }: CreditAnswers): "yes" | "no" | "ask" {
  const statuses = [taxpayer.status, ...(filing === "joint" && spouse ? [spouse.status] : [])];
  if (statuses.includes("yes")) return "yes";
  return statuses.some((status) => status !== "no") ? "ask" : "no";
}

export function refundableCredits(answers: CreditAnswers): CreditRow[] {
  const { filing, taxpayer, spouse, livedApartWithChild, legallySeparatedWithChild, paidOverHalfHomeCost } = answers;
  const people = filing === "joint" && spouse ? [taxpayer, spouse] : [taxpayer];
  const everyoneHasSsn = people.every((person) => person.workSsn);
  const someoneHasSsn = people.some((person) => person.workSsn);
  const separate = filing === "separate";
  const eitcSeparateAllowed = livedApartWithChild || Boolean(legallySeparatedWithChild);
  const adoptionSeparateAllowed = livedApartWithChild && paidOverHalfHomeCost !== false;
  const refunded = refundedPartStatus(answers);
  const row = (credit: string, form: string, blocked: string, note: string): CreditRow => ({
    credit,
    form,
    againstTax: blocked ? "no" : "yes",
    refunded: blocked ? "no" : refunded,
    note: blocked || note,
  });
  const noSsn =
    filing === "joint"
      ? "At least one spouse needs an SSN valid for work."
      : "The filer needs an SSN valid for work.";

  return [
    row(
      "Child Tax Credit",
      "Schedule 8812",
      someoneHasSsn ? "" : noSsn,
      "Each child also needs an SSN valid for work.",
    ),
    row(
      "Earned Income Tax Credit",
      "Schedule EIC",
      !everyoneHasSsn
        ? filing === "joint"
          ? "Both spouses need an SSN valid for work."
          : noSsn
        : separate && !eitcSeparateAllowed
          ? "Not on a separate return, unless spouses lived apart the last 6 months (or were legally separated under a written agreement at year-end) with a qualifying child."
          : "",
      separate
        ? "Allowed under the separated-spouse rule (qualifying child also needs an SSN valid for work)."
        : "A child without an SSN valid for work does not count for a larger credit.",
    ),
    row(
      "American Opportunity Credit",
      "Form 8863",
      separate ? "Not on a married-separate return." : someoneHasSsn ? "" : noSsn,
      "A student who is a dependent also needs an SSN valid for work.",
    ),
    row(
      "Adoption Credit",
      "Form 8839",
      separate && !adoptionSeparateAllowed
        ? "Not on a separate return, unless spouses lived apart the last 6 months, the eligible child lived with the filer over half the year, and the filer paid over half the home cost."
        : "",
      "An ITIN is enough for the filer.",
    ),
    {
      ...row(
        "Lifetime Learning Credit",
        "Form 8863",
        separate ? "Not on a married-separate return." : someoneHasSsn ? "" : noSsn,
        "Same SSN rule as the American Opportunity Credit.",
      ),
      refunded: "none",
    },
    {
      credit: "Credit for Other Dependents",
      form: "Schedule 8812",
      againstTax: "yes",
      refunded: "none",
      note: "An ITIN is enough for the filer and the dependent.",
    },
  ];
}

/** Turns "(c)(8)", "C-8" and "c08" into C08, the way the card prints it. */
export function normalizeStatusCode(text: string): string {
  const code = text.toUpperCase().replace(/[^A-Z0-9/]/g, "");
  // Work permit categories have one letter and one or two digits: matches "C8", rejects "C08" and "IR1".
  return /^[AC]\d$/.test(code) ? `${code[0]}0${code[1]}` : code;
}

/** Finds the statuses that a card or I-94 code can mean. Some codes fit more than one. */
export function findByStatusCode<T extends StatusCode>(statuses: readonly T[], text: string): T[] {
  const code = normalizeStatusCode(text);
  if (code.length < 2) return [];
  const exact = statuses.filter((status) => status.codes.includes(code));
  if (exact.length > 0) return exact;
  return statuses.filter((status) =>
    status.codeFamilies.some((family) => {
      const digits = code.slice(family.length);
      // One-letter families have two digits (F11), so F1 stays a student visa: matches "11", rejects "1".
      return code.startsWith(family) && (family.length > 1 ? /^\d{1,2}$/ : /^\d{2}$/).test(digits);
    }),
  );
}
