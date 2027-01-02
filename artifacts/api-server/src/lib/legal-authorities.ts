/**
 * Curated federal primary-authority legal research & citator index.
 *
 * Strictly verified free public federal HTTPS links (Title 26 U.S.C.,
 * U.S. Supreme Court / Appellate / Tax Court opinions, Treasury Regs / T.D.s,
 * Revenue Procedures, and core IRS publications). Clearly distinguishes
 * authority hierarchy and cross-links to live site guides, simulator rules,
 * and PostgreSQL publication corrections / tax parameters.
 */

import type { RuleId, TaxParameterInputRow } from "./neurosymbolic-rules";

export type AuthorityType =
  | "statute"
  | "supreme_court"
  | "appellate_case"
  | "tax_court"
  | "regulation"
  | "rev_proc"
  | "irs_pub";

export interface LegalAuthorityEntry {
  id: string;
  citation: string;
  title: string;
  type: AuthorityType;
  hierarchyRank: number;
  status: "In force" | "Amended (P.L. 119-21)" | "Circuit split / watch" | "Annual update";
  summary: string;
  keyHoldingOrRule: string;
  url: string;
  relatedRuleIds: RuleId[];
  relatedTopics: string[];
  parameterKeys: string[];
  keywords: string[];
}

export const AUTHORITY_TYPE_LABEL: Record<AuthorityType, string> = {
  statute: "Statute (IRC)",
  supreme_court: "U.S. Supreme Court",
  appellate_case: "Federal Appellate",
  tax_court: "U.S. Tax Court",
  regulation: "Treasury Reg / T.D.",
  rev_proc: "Rev. Proc. / Notice",
  irs_pub: "IRS Publication",
};

export const FEDERAL_LEGAL_AUTHORITIES: LegalAuthorityEntry[] = [
  {
    id: "irc-1j",
    citation: "26 U.S.C. 1(j)",
    title: "Individual Income Tax Rate Schedules (as amended by P.L. 119-21)",
    type: "statute",
    hierarchyRank: 1,
    status: "Amended (P.L. 119-21)",
    summary: "Establishes the seven ordinary federal income tax brackets (10% to 37%) and indexing.",
    keyHoldingOrRule: "P.L. 119-21 made the 7-bracket structure permanent starting in TY 2026.",
    url: "https://www.govinfo.gov/link/uscode/26/1",
    relatedRuleIds: ["standard_deduction"],
    relatedTopics: ["tax-law-and-forms"],
    parameterKeys: ["standard_deduction_single_mfs", "standard_deduction_mfj_qss"],
    keywords: ["bracket", "tax rate", "marginal", "obbba", "119-21"],
  },
  {
    id: "irc-24",
    citation: "26 U.S.C. 24",
    title: "Child Tax Credit, Additional Child Tax Credit & Credit for Other Dependents",
    type: "statute",
    hierarchyRank: 1,
    status: "Amended (P.L. 119-21)",
    summary: "Governs CTC per-child amounts, ACTC refundability floor, $50/$1,000 phaseout, and work-valid SSN rules.",
    keyHoldingOrRule: "Requires work-valid SSN issued by the return due date for qualifying child CTC and sets $500 ODC for other dependents.",
    url: "https://www.govinfo.gov/link/uscode/26/24",
    relatedRuleIds: ["ctc"],
    relatedTopics: ["tax-law-and-forms", "itin-caa-and-immigrant-support"],
    parameterKeys: ["child_tax_credit_max", "additional_child_tax_credit_refundable_max", "credit_for_other_dependents_max", "actc_earned_income_floor"],
    keywords: ["ctc", "actc", "odc", "child tax credit", "ssn", "itin", "prwora"],
  },
  {
    id: "irc-32",
    citation: "26 U.S.C. 32",
    title: "Earned Income Tax Credit (EITC)",
    type: "statute",
    hierarchyRank: 1,
    status: "In force",
    summary: "Establishes earned income credit percentages, phase-in/phase-out rates, investment cap, and MFS separation exception (32(d)).",
    keyHoldingOrRule: "IRC 32(d) permits Married Filing Separately filers who lived apart the last 6 months (or are legally separated) to claim EITC with a qualifying child.",
    url: "https://www.govinfo.gov/link/uscode/26/32",
    relatedRuleIds: ["eitc"],
    relatedTopics: ["tax-law-and-forms"],
    parameterKeys: ["eitc_max_0_children", "eitc_max_1_child", "eitc_max_2_children", "eitc_max_3_plus_children", "eitc_investment_income_limit"],
    keywords: ["eitc", "eic", "earned income", "mfs", "separated", "ban", "32(k)"],
  },
  {
    id: "irc-63",
    citation: "26 U.S.C. 63(c), (f)",
    title: "Standard Deduction, Dependent Limit, Age 65+ and Blind Add-Ons",
    type: "statute",
    hierarchyRank: 1,
    status: "Amended (P.L. 119-21)",
    summary: "Defines basic standard deduction, dependent earned-income cap (63(c)(5)), MFS spouse-itemizing override (63(c)(6)(A)), and extra age/blind amounts.",
    keyHoldingOrRule: "When one MFS spouse itemizes deductions, the other spouse's standard deduction drops to $0.",
    url: "https://www.govinfo.gov/link/uscode/26/63",
    relatedRuleIds: ["standard_deduction"],
    relatedTopics: ["tax-law-and-forms"],
    parameterKeys: ["standard_deduction_single_mfs", "standard_deduction_mfj_qss", "standard_deduction_hoh", "standard_deduction_dependent_minimum"],
    keywords: ["standard deduction", "dependent", "blind", "65", "mfs itemize"],
  },
  {
    id: "irc-86",
    citation: "26 U.S.C. 86",
    title: "Social Security and Tier 1 Railroad Retirement Benefits",
    type: "statute",
    hierarchyRank: 1,
    status: "In force",
    summary: "Sets provisional income formula and statutory $25,000/$34,000 (single) and $32,000/$44,000 (joint) thresholds.",
    keyHoldingOrRule: "MFS spouses who lived together at any time during the year have a $0 base amount (up to 85% taxable immediately).",
    url: "https://www.govinfo.gov/link/uscode/26/86",
    relatedRuleIds: ["social_security"],
    relatedTopics: ["tax-law-and-forms"],
    parameterKeys: ["social_security_base_single", "social_security_upper_single", "social_security_base_joint", "social_security_upper_joint"],
    keywords: ["social security", "ssa-1099", "provisional income", "85%", "50%"],
  },
  {
    id: "irc-151d5",
    citation: "26 U.S.C. 151(d)(5)",
    title: "Schedule 1-A Senior Deduction (TY 2025 through 2028)",
    type: "statute",
    hierarchyRank: 1,
    status: "Amended (P.L. 119-21)",
    summary: "Authorizes the additional deduction for filers age 65+ (phases out above $75,000 single / $150,000 joint MAGI; MFS ineligible).",
    keyHoldingOrRule: "Stacks on top of both basic standard deduction and the extra IRC 63(f) age 65+ standard deduction.",
    url: "https://www.govinfo.gov/link/uscode/26/151",
    relatedRuleIds: ["standard_deduction"],
    relatedTopics: ["tax-law-and-forms"],
    parameterKeys: ["schedule_1a_senior_max"],
    keywords: ["senior deduction", "schedule 1-a", "age 65", "obbba"],
  },
  {
    id: "irc-6213",
    citation: "26 U.S.C. 6213(a)",
    title: "Notice of Deficiency and 90-Day / 150-Day Tax Court Petition Deadline",
    type: "statute",
    hierarchyRank: 1,
    status: "In force",
    summary: "90 days (150 days if addressed outside the U.S.) to petition the U.S. Tax Court after a Statutory Notice of Deficiency.",
    keyHoldingOrRule: "Jurisdictional status is subject to active appellate split after Culp (3d Cir.) and Hallmark (Tax Ct.). Always advise timely filing.",
    url: "https://www.govinfo.gov/link/uscode/26/6213",
    relatedRuleIds: ["tax_court_post_filing"],
    relatedTopics: ["notices-transcripts-and-litc"],
    parameterKeys: [],
    keywords: ["90-day", "150-day", "deficiency", "tax court", "3219", "cp3219a", "notice"],
  },
  {
    id: "irc-7463",
    citation: "26 U.S.C. 7463",
    title: "Small Tax Case (S-Case) Simplified Procedures ($50,000 Cap)",
    type: "statute",
    hierarchyRank: 1,
    status: "In force",
    summary: "Simplified, lower-formality Tax Court procedure when disputed deficiency/liability does not exceed $50,000 per year.",
    keyHoldingOrRule: "S-case decisions are final and cannot be appealed or cited as precedent.",
    url: "https://www.govinfo.gov/link/uscode/26/7463",
    relatedRuleIds: ["tax_court_post_filing"],
    relatedTopics: ["notices-transcripts-and-litc"],
    parameterKeys: [],
    keywords: ["s-case", "small tax case", "50000", "tax court", "litc"],
  },
  {
    id: "irc-7701b",
    citation: "26 U.S.C. 7701(b)(3)",
    title: "Substantial Presence Test (183-Day Formula) and Exempt Individuals",
    type: "statute",
    hierarchyRank: 1,
    status: "In force",
    summary: "Defines resident vs. nonresident alien tax status using weighted 3-year day count and F/J/M/Q exempt-individual carve-outs.",
    keyHoldingOrRule: "Exempt students/scholars file Form 8843 and exclude exempt days from SPT count.",
    url: "https://www.govinfo.gov/link/uscode/26/7701",
    relatedRuleIds: ["spt_residency"],
    relatedTopics: ["itin-caa-and-immigrant-support"],
    parameterKeys: [],
    keywords: ["spt", "substantial presence", "183", "1040-nr", "8843", "f-1", "j-1"],
  },
  {
    id: "scotus-boechler",
    citation: "Boechler, P.C. v. Commissioner, 596 U.S. 199 (2022)",
    title: "Equitable Tolling of 30-Day CDP Tax Court Deadline",
    type: "supreme_court",
    hierarchyRank: 2,
    status: "In force",
    summary: "Supreme Court unanimously held the 30-day deadline under IRC 6330(d)(1) for Collection Due Process petitions is nonjurisdictional and subject to equitable tolling.",
    keyHoldingOrRule: "Opened taxpayer arguments for equitable tolling on missed CDP deadlines; refer late notices promptly to an LITC.",
    url: "https://www.supremecourt.gov/opinions/21pdf/20-1472_5i36.pdf",
    relatedRuleIds: ["tax_court_post_filing"],
    relatedTopics: ["notices-transcripts-and-litc"],
    parameterKeys: [],
    keywords: ["boechler", "cdp", "equitable tolling", "6330", "30-day", "tax court"],
  },
  {
    id: "scotus-loper-bright",
    citation: "Loper Bright Enterprises v. Raimondo, 603 U.S. 369 (2024)",
    title: "End of Chevron Deference to Agency Statutory Interpretations",
    type: "supreme_court",
    hierarchyRank: 2,
    status: "In force",
    summary: "Overruled Chevron U.S.A. Inc. v. NRDC; federal courts exercise independent judgment in deciding statutory ambiguity rather than deferring to Treasury/IRS regulations.",
    keyHoldingOrRule: "Distinguish statutory text from sub-regulatory IRS guidance or forms during disputes; note pending litigation in Law Watch.",
    url: "https://www.supremecourt.gov/opinions/23pdf/22-451_7m58.pdf",
    relatedRuleIds: ["tax_court_post_filing"],
    relatedTopics: ["notices-transcripts-and-litc", "tax-law-and-forms"],
    parameterKeys: [],
    keywords: ["loper bright", "chevron", "regulation", "deference", "litigation"],
  },
  {
    id: "ca3-culp",
    citation: "Culp v. Commissioner, 75 F.4th 196 (3d Cir. 2023)",
    title: "Appellate Split on IRC 6213(a) 90-Day Deficiency Deadline",
    type: "appellate_case",
    hierarchyRank: 3,
    status: "Circuit split / watch",
    summary: "Third Circuit held the 90-day deficiency petition deadline is nonjurisdictional and subject to equitable tolling, splitting from Hallmark Research Collective in the Tax Court.",
    keyHoldingOrRule: "Outside the 3d Cir. (and 2d Cir. Buller), Tax Court continues applying Hallmark jurisdictional dismissal; never rely on late filing.",
    url: "https://www.govinfo.gov/content/pkg/USCOURTS-ca3-22-01789/pdf/USCOURTS-ca3-22-01789-0.pdf",
    relatedRuleIds: ["tax_court_post_filing"],
    relatedTopics: ["notices-transcripts-and-litc"],
    parameterKeys: [],
    keywords: ["culp", "hallmark", "90-day", "jurisdictional", "circuit split", "6213"],
  },
  {
    id: "tc-hallmark",
    citation: "Hallmark Research Collective v. Commissioner, 159 T.C. 126 (2022)",
    title: "Tax Court Holding That 90-Day Deficiency Deadline Is Jurisdictional",
    type: "tax_court",
    hierarchyRank: 4,
    status: "Circuit split / watch",
    summary: "Full Tax Court declined to extend Boechler to IRC 6213(a), dismissing a petition filed one day late.",
    keyHoldingOrRule: "Treat the 90-day (150-day foreign) date printed on Letter 3219 / CP3219A as hard and final.",
    url: "https://www.ustaxcourt.gov/resources/opinions/",
    relatedRuleIds: ["tax_court_post_filing"],
    relatedTopics: ["notices-transcripts-and-litc"],
    parameterKeys: [],
    keywords: ["hallmark", "90-day", "one day late", "jurisdictional", "tax court"],
  },
  {
    id: "tc-cohan",
    citation: "Cohan v. Commissioner, 39 F.2d 540 (2d Cir. 1930)",
    title: "Reconstruction of Unsubstantiated Deductible Expenses",
    type: "appellate_case",
    hierarchyRank: 3,
    status: "In force",
    summary: "Permits reasonable estimation of deductible business expenses when evidence confirms expenses occurred but exact receipts are missing (except IRC 274(d) listed property/travel/meals).",
    keyHoldingOrRule: "Helps in LITC/audit reconstruction; VITA preparers still require credible taxpayer records.",
    url: "https://www.irs.gov/pub/irs-pdf/p535.pdf",
    relatedRuleIds: ["vita_scope"],
    relatedTopics: ["tax-law-and-forms"],
    parameterKeys: ["vita_schedule_c_expense_limit"],
    keywords: ["cohan", "receipts", "reconstruction", "schedule c", "audit"],
  },
  {
    id: "td-10064",
    citation: "T.D. 10064 / IRS Schedule 3-A",
    title: "Treasury Decision on PRWORA Refundable Credit Eligibility",
    type: "regulation",
    hierarchyRank: 5,
    status: "Amended (P.L. 119-21)",
    summary: "Implements federal benefit/refundable credit verification procedures and citizenship/work-authorized status guidance for Schedule 3-A.",
    keyHoldingOrRule: "Keep official IRS rule effective dates distinct from pending federal litigation or draft form instructions.",
    url: "https://www.irs.gov/credits-deductions/individuals/earned-income-tax-credit-eitc",
    relatedRuleIds: ["eitc", "ctc"],
    relatedTopics: ["itin-caa-and-immigrant-support"],
    parameterKeys: [],
    keywords: ["td 10064", "schedule 3-a", "prwora", "itin", "refundable credit"],
  },
  {
    id: "rev-proc-2025-32",
    citation: "Rev. Proc. 2025-32",
    title: "Tax Year 2026 Inflation-Adjusted Tax Parameters",
    type: "rev_proc",
    hierarchyRank: 6,
    status: "Annual update",
    summary: "Official IRS annual inflation adjustments for standard deductions, tax brackets, EITC caps, HSA limits, and phaseouts for TY 2026.",
    keyHoldingOrRule: "Primary authoritative citation for TY 2026 figures stored in tax_parameters.",
    url: "https://www.irs.gov/pub/irs-drop/rp-25-32.pdf",
    relatedRuleIds: ["standard_deduction", "eitc", "ctc"],
    relatedTopics: ["tax-law-and-forms"],
    parameterKeys: ["standard_deduction_single_mfs", "standard_deduction_mfj_qss", "eitc_investment_income_limit"],
    keywords: ["rev proc", "2026", "inflation", "standard deduction", "eitc"],
  },
  {
    id: "pub-4012",
    citation: "IRS Pub. 4012 (VITA/TCE Volunteer Resource Guide)",
    title: "VITA / TCE Volunteer Resource Guide & Scope of Service",
    type: "irs_pub",
    hierarchyRank: 7,
    status: "Annual update",
    summary: "Desk reference for VITA/TCE certified volunteers covering intake, scope, credits, and software steps.",
    keyHoldingOrRule: "Always check active Publication Corrections before relying on printed page charts.",
    url: "https://www.irs.gov/pub/irs-pdf/p4012.pdf",
    relatedRuleIds: ["vita_scope", "eitc", "ctc", "standard_deduction"],
    relatedTopics: ["virtual-diy-and-scope", "training-cert-and-errata"],
    parameterKeys: ["vita_general_income_guideline", "vita_schedule_c_expense_limit"],
    keywords: ["4012", "vita", "scope", "tab d", "volunteer resource guide"],
  },
];

export interface AuthoritySearchResult {
  query: string;
  total: number;
  scopeDisclosure: string;
  authorities: {
    entry: LegalAuthorityEntry;
    typeLabel: string;
    matchingParameters: { parameterKey: string; label: string; valueText: string; taxYear: number }[];
    correctionCount: number;
  }[];
}

export function searchFederalAuthorities(
  query: string,
  typeFilter: string | undefined,
  params: readonly TaxParameterInputRow[],
  correctionPubs: readonly { publicationLabel: string; count: number }[] = [],
): AuthoritySearchResult {
  const q = query.trim().toLowerCase();
  const terms = q.split(/\s+/).filter((t) => t.length >= 2);

  const filtered = FEDERAL_LEGAL_AUTHORITIES.filter((entry) => {
    if (typeFilter && typeFilter !== "all" && entry.type !== typeFilter) {
      return false;
    }
    if (terms.length === 0) return true;
    const haystack = [
      entry.citation,
      entry.title,
      entry.summary,
      entry.keyHoldingOrRule,
      ...entry.keywords,
      ...entry.parameterKeys,
    ]
      .join(" ")
      .toLowerCase();
    return terms.every((t) => haystack.includes(t));
  }).sort((a, b) => a.hierarchyRank - b.hierarchyRank || a.citation.localeCompare(b.citation));

  const authorities = filtered.map((entry) => {
    const latestParams = entry.parameterKeys
      .map((key) =>
        params
          .filter((p) => p.parameterKey === key)
          .sort((a, b) => b.taxYear - a.taxYear)[0],
      )
      .filter((p): p is TaxParameterInputRow => Boolean(p))
      .map((p) => ({
        parameterKey: p.parameterKey,
        label: p.label,
        valueText: p.valueText,
        taxYear: p.taxYear,
      }));

    const pubToken = entry.citation.match(/Pub\.\s*(\d+)/i)?.[1];
    const correctionCount = pubToken
      ? correctionPubs
          .filter((c) => c.publicationLabel.includes(pubToken))
          .reduce((sum, c) => sum + c.count, 0)
      : 0;

    return {
      entry,
      typeLabel: AUTHORITY_TYPE_LABEL[entry.type],
      matchingParameters: latestParams,
      correctionCount,
    };
  });

  return {
    query: query.trim(),
    total: authorities.length,
    scopeDisclosure:
      "Covers curated, verified free federal primary authorities (IRC, U.S. Supreme Court, Tax Court, Treasury Decisions, Rev. Procs, and IRS Publications) linked to live PostgreSQL tax numbers and errata. Does not include proprietary state, estate, or corporate citator databases.",
    authorities,
  };
}
