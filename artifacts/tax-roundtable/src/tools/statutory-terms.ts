export interface StatutoryTermEntry {
  term: string;
  aliases: string[];
  shortTitle: string;
  definition: string;
  citation: string;
  url: string;
}

export const STATUTORY_TERMS: StatutoryTermEntry[] = [
  {
    term: "MAGI",
    aliases: ["modified adjusted gross income"],
    shortTitle: "Modified Adjusted Gross Income",
    definition:
      "Adjusted gross income with specific statutory add-backs depending on the credit or deduction (for example, tax-exempt interest or foreign earned income exclusion).",
    citation: "26 U.S.C. 24, 32, 36B, 86",
    url: "https://www.irs.gov/e-file-providers/definition-of-adjusted-gross-income",
  },
  {
    term: "AGI",
    aliases: ["adjusted gross income"],
    shortTitle: "Adjusted Gross Income",
    definition:
      "Gross income minus above-the-line adjustments on Schedule 1 (such as educator expenses, student loan interest, and half of self-employment tax). Reported on Form 1040 line 11.",
    citation: "26 U.S.C. 62",
    url: "https://www.irs.gov/e-file-providers/definition-of-adjusted-gross-income",
  },
  {
    term: "EITC",
    aliases: ["EIC", "Earned Income Tax Credit"],
    shortTitle: "Earned Income Tax Credit",
    definition:
      "Refundable federal tax credit for low- to moderate-income working individuals and families, subject to earned income, AGI, investment income, and work-valid SSN rules.",
    citation: "26 U.S.C. 32; IRS Pub. 596",
    url: "https://www.irs.gov/credits-deductions/individuals/earned-income-tax-credit-eitc",
  },
  {
    term: "CTC",
    aliases: ["Child Tax Credit"],
    shortTitle: "Child Tax Credit",
    definition:
      "Tax credit for qualifying children under age 17 with work-valid SSNs, reducing tax dollar-for-dollar before any refundable Additional Child Tax Credit.",
    citation: "26 U.S.C. 24; Schedule 8812",
    url: "https://www.irs.gov/credits-deductions/individuals/child-tax-credit",
  },
  {
    term: "ACTC",
    aliases: ["Additional Child Tax Credit"],
    shortTitle: "Additional Child Tax Credit",
    definition:
      "Refundable portion of the Child Tax Credit computed as 15% of earned income above the statutory floor, capped per qualifying child.",
    citation: "26 U.S.C. 24(d); Schedule 8812",
    url: "https://www.irs.gov/pub/irs-pdf/i1040s8.pdf",
  },
  {
    term: "ODC",
    aliases: ["Credit for Other Dependents"],
    shortTitle: "Credit for Other Dependents",
    definition:
      "Nonrefundable $500 credit for dependents who do not qualify for the Child Tax Credit, including older children, dependent parents, and ITIN dependents.",
    citation: "26 U.S.C. 24(h)(4)",
    url: "https://www.irs.gov/credits-deductions/individuals/child-tax-credit",
  },
  {
    term: "ITIN",
    aliases: ["Individual Taxpayer Identification Number"],
    shortTitle: "Individual Taxpayer Identification Number",
    definition:
      "Nine-digit tax processing number issued by the IRS via Form W-7 for individuals required to have a U.S. taxpayer identification number who are ineligible for an SSN.",
    citation: "26 U.S.C. 6109; Form W-7",
    url: "https://www.irs.gov/individuals/international-taxpayers/taxpayer-identification-numbers-tin",
  },
  {
    term: "IP PIN",
    aliases: ["Identity Protection PIN"],
    shortTitle: "Identity Protection PIN",
    definition:
      "Six-digit annual number assigned by the IRS to prevent unauthorized filing under a taxpayer's SSN or ITIN. Reissued each calendar year.",
    citation: "IRS IP PIN Program",
    url: "https://www.irs.gov/identity-theft-fraud-scams/get-an-identity-protection-pin",
  },
  {
    term: "PRWORA",
    aliases: ["Personal Responsibility and Work Opportunity Reconciliation Act"],
    shortTitle: "PRWORA Federal Benefit Rules",
    definition:
      "Federal statutory framework restricting certain refundable tax credits and public benefits based on qualified citizenship or immigration status under current regulations.",
    citation: "8 U.S.C. 1611; T.D. 10064",
    url: "https://www.irs.gov/credits-deductions/individuals/earned-income-tax-credit-eitc",
  },
  {
    term: "OBBBA",
    aliases: ["P.L. 119-21"],
    shortTitle: "Public Law 119-21 (2025 Tax Law)",
    definition:
      "Federal tax legislation enacted in 2025 amending IRC rate schedules, standard deductions, Schedule 1-A deductions (tips, overtime, seniors, car loan interest), and refundable credit rules.",
    citation: "P.L. 119-21 (26 U.S.C.)",
    url: "https://www.irs.gov/newsroom/one-big-beautiful-bill-provisions",
  },
  {
    term: "Schedule 1-A",
    aliases: ["Sch. 1-A"],
    shortTitle: "IRS Schedule 1-A",
    definition:
      "Additional deductions schedule covering qualified tips, qualified overtime, passenger vehicle loan interest, and the age 65+ senior deduction.",
    citation: "26 U.S.C. 151(d)(5), 224, 225",
    url: "https://www.irs.gov/forms-pubs/about-form-1040",
  },
  {
    term: "SPT",
    aliases: ["Substantial Presence Test"],
    shortTitle: "Substantial Presence Test",
    definition:
      "Weighted 3-year physical presence day-count test (31 days current year AND 183 weighted days) used to classify resident vs. nonresident aliens.",
    citation: "26 U.S.C. 7701(b)(3); Pub. 519",
    url: "https://www.irs.gov/individuals/international-taxpayers/substantial-presence-test",
  },
  {
    term: "APTC",
    aliases: ["Advance Premium Tax Credit"],
    shortTitle: "Advance Premium Tax Credit",
    definition:
      "Monthly Marketplace health insurance subsidies reported on Form 1095-A and reconciled against actual household income on Form 8962.",
    citation: "26 U.S.C. 36B; Form 8962",
    url: "https://www.irs.gov/affordable-care-act/individuals-and-families/premium-tax-credit",
  },
  {
    term: "FPL",
    aliases: ["Federal Poverty Line", "federal poverty level"],
    shortTitle: "Federal Poverty Line",
    definition:
      "Annual HHS income guidelines used for Premium Tax Credit eligibility and IRS Low Income Taxpayer Clinic / TAS hardship screening (including 250% FPL thresholds).",
    citation: "42 U.S.C. 9902(2); Form 8962",
    url: "https://www.irs.gov/pub/irs-pdf/i8962.pdf",
  },
  {
    term: "LITC",
    aliases: ["Low Income Taxpayer Clinic"],
    shortTitle: "Low Income Taxpayer Clinic",
    definition:
      "Independent grant-funded clinic offering free or low-cost legal representation in IRS disputes, audits, appeals, collections, and U.S. Tax Court cases.",
    citation: "26 U.S.C. 7526",
    url: "https://www.irs.gov/advocate/low-income-taxpayer-clinics",
  },
  {
    term: "TAS",
    aliases: ["Taxpayer Advocate Service"],
    shortTitle: "Taxpayer Advocate Service",
    definition:
      "Independent organization inside the IRS that helps taxpayers facing economic hardship, systemic delays, or unresolved IRS issues via Form 911.",
    citation: "26 U.S.C. 7803(c); Form 911",
    url: "https://www.taxpayeradvocate.irs.gov/",
  },
  {
    term: "OBR",
    aliases: ["Offset Bypass Refund"],
    shortTitle: "Offset Bypass Refund",
    definition:
      "Discretionary TAS procedure allowing the IRS to release part or all of a refund that would otherwise be offset to an existing federal tax debt due to documented economic hardship.",
    citation: "IRM 21.4.6.5.12.1",
    url: "https://www.taxpayeradvocate.irs.gov/",
  },
  {
    term: "CNC",
    aliases: ["Currently Not Collectible"],
    shortTitle: "Currently Not Collectible Status",
    definition:
      "IRS collection status temporarily pausing active levy or wage garnishment when paying basic living expenses prevents the taxpayer from making tax payments.",
    citation: "IRM 5.16.1",
    url: "https://www.irs.gov/businesses/small-businesses-self-employed/temporarily-delay-the-collection-process",
  },
  {
    term: "CDP",
    aliases: ["Collection Due Process"],
    shortTitle: "Collection Due Process Hearing",
    definition:
      "Statutory right to an independent IRS Appeals hearing (usually 30 days from LT11 / CP90 / Notice of Federal Tax Lien) with Tax Court review under Boechler.",
    citation: "26 U.S.C. 6320, 6330",
    url: "https://www.irs.gov/appeals/collection-due-process-cdp-faqs",
  },
  {
    term: "S-Case",
    aliases: ["small tax case"],
    shortTitle: "U.S. Tax Court Small Tax Case",
    definition:
      "Simplified Tax Court procedure for disputes of $50,000 or less per tax year. Decisions are final and cannot be appealed.",
    citation: "26 U.S.C. 7463",
    url: "https://www.govinfo.gov/link/uscode/26/7463",
  },
  {
    term: "QSS",
    aliases: ["Qualifying Surviving Spouse"],
    shortTitle: "Qualifying Surviving Spouse",
    definition:
      "Filing status available for two tax years after the year of a spouse's death if the taxpayer has a dependent child and meets support tests (same brackets as MFJ).",
    citation: "26 U.S.C. 2(a)",
    url: "https://www.irs.gov/publications/p501",
  },
  {
    term: "HoH",
    aliases: ["Head of Household"],
    shortTitle: "Head of Household",
    definition:
      "Filing status for unmarried taxpayers (or considered unmarried) who paid more than half the cost of keeping up a home for a qualifying person.",
    citation: "26 U.S.C. 2(b)",
    url: "https://www.irs.gov/publications/p501",
  },
  {
    term: "MFS",
    aliases: ["Married Filing Separately"],
    shortTitle: "Married Filing Separately",
    definition:
      "Separate return status for married filers. Triggers special rules for EITC, standard deduction (if spouse itemizes), Social Security taxability, and student loan interest.",
    citation: "26 U.S.C. 1(d), 32(d), 63(c)(6), 86(c)(2)",
    url: "https://www.irs.gov/publications/p501",
  },
  {
    term: "Form 13614-C",
    aliases: ["13614-C"],
    shortTitle: "Intake/Interview and Quality Review Sheet",
    definition:
      "Required IRS intake questionnaire completed by every VITA/TCE taxpayer before return preparation and quality review.",
    citation: "IRS Form 13614-C; Pub. 5101",
    url: "https://www.irs.gov/pub/irs-pdf/f13614c.pdf",
  },
  {
    term: "Form 8843",
    aliases: ["8843"],
    shortTitle: "Statement for Exempt Individuals",
    definition:
      "Required informational statement filed by exempt F, J, M, or Q students and scholars to exclude days from the Substantial Presence Test.",
    citation: "26 U.S.C. 7701(b)(5); Form 8843",
    url: "https://www.irs.gov/forms-pubs/about-form-8843",
  },
  {
    term: "Form 1040-NR",
    aliases: ["1040-NR"],
    shortTitle: "U.S. Nonresident Alien Income Tax Return",
    definition:
      "Federal return filed by nonresident aliens with U.S.-source taxable income. Requires Foreign Student or International certification at VITA sites.",
    citation: "IRS Pub. 519; Form 1040-NR",
    url: "https://www.irs.gov/forms-pubs/about-form-1040-nr",
  },
  {
    term: "QBI",
    aliases: ["qualified business income"],
    shortTitle: "Qualified Business Income Deduction",
    definition:
      "Section 199A deduction allowing eligible sole proprietors and pass-through owners to deduct up to 20% of qualified business income (subject to scope rules).",
    citation: "26 U.S.C. 199A",
    url: "https://www.irs.gov/newsroom/qualified-business-income-deduction",
  },
  {
    term: "SALT",
    aliases: ["state and local tax"],
    shortTitle: "State and Local Tax Deduction Cap",
    definition:
      "Itemized deduction limit on state and local income, sales, and property taxes on Schedule A.",
    citation: "26 U.S.C. 164(b)(6)",
    url: "https://www.irs.gov/publications/p17",
  },
];

const TERM_LOOKUP = new Map<string, StatutoryTermEntry>();
const ALL_PHRASES: string[] = [];
for (const entry of STATUTORY_TERMS) {
  TERM_LOOKUP.set(entry.term.toLowerCase(), entry);
  ALL_PHRASES.push(entry.term);
  for (const alias of entry.aliases) {
    TERM_LOOKUP.set(alias.toLowerCase(), entry);
    ALL_PHRASES.push(alias);
  }
}

ALL_PHRASES.sort((a, b) => b.length - a.length);

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const TERM_REGEX = new RegExp(
  `\\b(${ALL_PHRASES.map(escapeRegex).join("|")})\\b`,
  "g",
);

export type TermSegment =
  | { kind: "text"; value: string }
  | { kind: "term"; matched: string; entry: StatutoryTermEntry };

/**
 * Splits plain text into literal segments and inline statutory term matches.
 * Only annotates the FIRST occurrence of each distinct term per paragraph
 * to keep reading clean and calm.
 */
export function annotateStatutoryTerms(text: string): TermSegment[] {
  if (!text) return [];
  const segments: TermSegment[] = [];
  const seen = new Set<string>();
  let lastIndex = 0;

  TERM_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = TERM_REGEX.exec(text)) !== null) {
    const raw = match[1]!;
    const entry = TERM_LOOKUP.get(raw.toLowerCase());
    if (!entry) continue;
    // Match short all-caps acronyms case-sensitively to avoid false hits like "agi" inside words.
    if (entry.term.length <= 4 && raw !== raw.toUpperCase() && raw.toLowerCase() !== entry.aliases[0]?.toLowerCase()) {
      continue;
    }
    if (seen.has(entry.term)) continue;
    seen.add(entry.term);

    if (match.index > lastIndex) {
      segments.push({ kind: "text", value: text.slice(lastIndex, match.index) });
    }
    segments.push({ kind: "term", matched: raw, entry });
    lastIndex = match.index + raw.length;
  }

  if (lastIndex < text.length) {
    segments.push({ kind: "text", value: text.slice(lastIndex) });
  }
  return segments;
}
