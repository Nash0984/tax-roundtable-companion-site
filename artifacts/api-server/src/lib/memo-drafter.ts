/**
 * Deterministic Zero-PII VITA / LITC Technical Issue Memo Drafter.
 *
 * Combines the Household Fact Graph, Form 1040 computation, active PostgreSQL
 * `pub_corrections`, and verified federal legal authorities into a clean,
 * structured, exportable Markdown memo with zero fabricated citations.
 */

import {
  evaluateHouseholdGraph,
  type HouseholdGraphEvaluation,
} from "./household-fact-graph";
import { FEDERAL_LEGAL_AUTHORITIES } from "./legal-authorities";
import type {
  RuleId,
  StructuredRuleFacts,
  TaxParameterInputRow,
} from "./neurosymbolic-rules";

export interface MemoCorrectionRef {
  publication: string;
  page: string;
  status: string;
  whatToDoInstead: string;
}

export interface DraftedMemo {
  title: string;
  taxYear: number;
  generatedOn: string;
  issueSummary: string;
  shortConclusion: string;
  markdown: string;
  authoritiesCited: { citation: string; url: string }[];
  correctionsFlagged: MemoCorrectionRef[];
  household: HouseholdGraphEvaluation;
}

export function draftTechnicalMemo(input: {
  issueTitle: string;
  noticeCode?: string;
  focusRuleId?: RuleId;
  taxYear: number;
  facts: StructuredRuleFacts;
  params: readonly TaxParameterInputRow[];
  corrections: readonly MemoCorrectionRef[];
}): DraftedMemo {
  const household = evaluateHouseholdGraph(input.taxYear, input.params, input.facts);
  const generatedOn = new Date().toISOString().slice(0, 10);
  const focusRule = input.focusRuleId
    ? household.ruleTraces.find((r) => r.ruleId === input.focusRuleId)
    : undefined;

  const est = household.taxEstimate;
  const relevantRules = focusRule
    ? [focusRule]
    : household.ruleTraces.filter((r) => r.factsUsed.length > 0 || r.verdictStatus !== "needs_facts").slice(0, 4);

  const authoritiesMap = new Map<string, string>();
  for (const auth of FEDERAL_LEGAL_AUTHORITIES) {
    if (
      (input.focusRuleId && auth.relatedRuleIds.includes(input.focusRuleId)) ||
      relevantRules.some((r) => auth.relatedRuleIds.includes(r.ruleId))
    ) {
      authoritiesMap.set(auth.citation, auth.url);
    }
  }
  for (const r of relevantRules) {
    for (const c of r.citations) {
      if (c.url.startsWith("https://")) authoritiesMap.set(c.label, c.url);
    }
  }
  const authoritiesCited = [...authoritiesMap.entries()]
    .slice(0, 10)
    .map(([citation, url]) => ({ citation, url }));

  const title =
    input.issueTitle.trim() ||
    (input.noticeCode
      ? `Technical Issue Memo: ${input.noticeCode.toUpperCase()} (TY ${input.taxYear})`
      : focusRule
        ? `Technical Issue Memo: ${focusRule.ruleTitle} (TY ${input.taxYear})`
        : `Household Tax Analysis Memo (TY ${input.taxYear})`);

  const conclusionParts: string[] = [];
  if (focusRule) {
    conclusionParts.push(focusRule.headline);
  }
  if (est.ready && est.netTaxOrRefund !== null) {
    const scopeNote =
      est.totalPayments > 0
        ? "after self-employment tax, NIIT, excess APTC, and reported payments/withholding"
        : "including self-employment tax, NIIT, and excess APTC where entered; before W-2 withholding";
    if (est.netTaxOrRefund < 0) {
      conclusionParts.push(
        `Estimated net federal refund of $${Math.abs(est.netTaxOrRefund).toLocaleString("en-US")} (${scopeNote}).`,
      );
    } else {
      conclusionParts.push(
        `Estimated net federal balance due of $${est.netTaxOrRefund.toLocaleString("en-US")} (${scopeNote}).`,
      );
    }
  }
  if (conclusionParts.length === 0) {
    conclusionParts.push(
      "Additional non-identifying facts are needed to finalize eligibility and dollar estimates.",
    );
  }
  const shortConclusion = conclusionParts.join(" ");

  const correctionsFlagged = input.corrections.slice(0, 5);

  const lines: string[] = [
    `# ${title}`,
    "",
    `**Date:** ${generatedOn} | **Tax Year:** ${input.taxYear} | **Status:** Zero-PII volunteer reference memo (not legal or tax advice)`,
    "",
    "## 1. Issue Presented",
    input.noticeCode
      ? `Evaluate statutory eligibility, deadlines, credits, and volunteer/referral scope for IRS notice/code **${input.noticeCode.toUpperCase()}** under tax year ${input.taxYear} federal rules.`
      : `Evaluate federal statutory eligibility, tax computation, and defeasible exceptions for the non-identifying household facts supplied for tax year ${input.taxYear}.`,
    "",
    "## 2. Short Conclusion",
    shortConclusion,
    "",
    "## 3. Non-Identifying Facts Supplied",
  ];

  if (household.activeFacts.length === 0) {
    lines.push("- No structured household facts were supplied yet.");
  } else {
    for (const f of household.activeFacts) {
      lines.push(`- **${f.label}:** ${f.value}`);
    }
  }

  if (est.ready) {
    lines.push("", `## 4. Form 1040 Estimate Summary (TY ${input.taxYear})`);
    for (const line of est.lines) {
      const amt = line.amount !== null ? `$${line.amount.toLocaleString("en-US")}` : "N/A";
      lines.push(`- **${line.label}:** ${amt} (${line.detail}) [${line.authorityCitation}]`);
    }
  }

  lines.push("", "## 5. Rule-by-Rule Statutory Analysis");
  if (relevantRules.length === 0) {
    lines.push("- Supply income, filing status, or dependent facts to trigger rule-specific analysis.");
  } else {
    for (const r of relevantRules) {
      lines.push("", `### ${r.ruleTitle}`, `**Verdict:** ${r.headline}`, "", r.summary, "");
      for (const s of r.steps) {
        const calc = s.calculation ? ` (${s.calculation})` : "";
        lines.push(`- [${s.status.toUpperCase()}] **${s.label}:** ${s.ruleText}${calc} [${s.authorityCitation}]`);
      }
      if (r.exceptionsChecked.length > 0) {
        lines.push("", "**Exceptions checked:**");
        for (const ex of r.exceptionsChecked) {
          lines.push(`- **${ex.label} (${ex.status}):** ${ex.detail} [${ex.authorityCitation}]`);
        }
      }
    }
  }

  if (correctionsFlagged.length > 0) {
    lines.push("", "## 6. Active Publication Corrections Flagged");
    for (const c of correctionsFlagged) {
      lines.push(`- **${c.publication}${c.page ? ` (p. ${c.page})` : ""}** [${c.status}]: ${c.whatToDoInstead}`);
    }
  }

  lines.push("", "## 7. Authorities Cited");
  for (const a of authoritiesCited) {
    lines.push(`- [${a.citation}](${a.url})`);
  }

  lines.push(
    "",
    "## 8. Recommended Next Step & Zero-PII Attestation",
    "- Confirm missing facts listed in the proof tree against Form 13614-C and primary taxpayer documents in authorized tax software.",
    "- If out of VITA scope, disputed, or post-filing, refer to IRS Free File, a Low Income Taxpayer Clinic (LITC), or the Taxpayer Advocate Service (TAS) Form 911.",
    "- **Zero-PII Attestation:** This memo excludes taxpayer names, SSNs, ITINs, EINs, addresses, phone numbers, email addresses, and bank numbers.",
  );

  return {
    title,
    taxYear: input.taxYear,
    generatedOn,
    issueSummary:
      input.noticeCode
        ? `Analysis for ${input.noticeCode.toUpperCase()} (TY ${input.taxYear})`
        : `Household statutory & computation memo (TY ${input.taxYear})`,
    shortConclusion,
    markdown: lines.join("\n"),
    authoritiesCited,
    correctionsFlagged,
    household,
  };
}
