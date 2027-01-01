/**
 * Plain-language, zero-PII checks for H.R. 11373 (Taxpayer Assistance and Service Act):
 * 1. Before e-filing: EFIN, PTIN, bank account ownership, and Form 8879 re-signing.
 * 2. Balance-due hardship: 250% FPL check and pre-file Form 911 OBR hold warning.
 * 3. IRS letters: $100,000 Tax Court S-case flag, 2/10-year credit ban review, and due dates.
 */

export type EfilePreparerRole = "vita_volunteer" | "paid_preparer";
export type BankOwnershipStatus = "taxpayer_verified" | "staff_or_third_party" | "no_direct_deposit";
export type PostQrChangeStatus = "none" | "bank_changed" | "address_changed" | "both_changed";

export interface PreQueueGuardInput {
  efinVerified: boolean;
  preparerRole: EfilePreparerRole;
  ptinVerified: boolean;
  bankOwnership: BankOwnershipStatus;
  postQrChange: PostQrChangeStatus;
  form8879Resigned: boolean;
}

export interface GuardFinding {
  severity: "block" | "warn" | "pass";
  code: string;
  title: string;
  detail: string;
  citation: string;
}

export interface PreQueueGuardResult {
  canReleaseToQueue: boolean;
  requiresForm8879Resign: boolean;
  findings: GuardFinding[];
  handoffNote: string;
}

export function evaluatePreQueueGuard(input: PreQueueGuardInput): PreQueueGuardResult {
  const findings: GuardFinding[] = [];

  if (!input.efinVerified) {
    findings.push({
      severity: "block",
      code: "EFIN_NEEDED",
      title: "Confirm the site EFIN first",
      detail:
        "Check with the site coordinator that an active 6-digit IRS site EFIN is loaded in the tax software before e-filing.",
      citation: "H.R. 11373 Sec. 2502 (mandatory blocking starts Dec. 28, 2028)",
    });
  } else {
    findings.push({
      severity: "pass",
      code: "EFIN_OK",
      title: "Active site EFIN confirmed",
      detail: "Return uses the site's verified 6-digit EFIN.",
      citation: "H.R. 11373 Sec. 2502",
    });
  }

  if (input.preparerRole === "paid_preparer") {
    if (!input.ptinVerified) {
      findings.push({
        severity: "block",
        code: "PTIN_REQUIRED",
        title: "Paid preparer needs an active PTIN",
        detail:
          "Confirm the paid preparer's active PTIN before e-filing. Paid-preparer suitability and up to 18 hours of yearly training start June 26, 2027.",
        citation: "H.R. 11373 Secs. 2503–2504 (26 U.S.C. § 6109, § 6695)",
      });
    } else {
      findings.push({
        severity: "pass",
        code: "PTIN_OK",
        title: "Paid preparer PTIN confirmed",
        detail: "Track June 26, 2027 PTIN suitability and annual continuing-education rules.",
        citation: "H.R. 11373 Sec. 2504",
      });
    }
  } else {
    findings.push({
      severity: "pass",
      code: "VITA_PTIN_EXEMPT",
      title: "Unpaid VITA/TCE volunteer (no PTIN needed)",
      detail: "Make sure the volunteer holds current Link & Learn certification and a signed Form 13615.",
      citation: "26 CFR § 1.6109-2(h)",
    });
  }

  if (input.bankOwnership === "staff_or_third_party") {
    findings.push({
      severity: "block",
      code: "BANK_BLOCKED",
      title: "Stop: Refund cannot go to a volunteer or site bank account",
      detail:
        "Direct deposit must go only to an account in the client's (or spouse's) name. Redirecting a refund carries a 100% penalty for paid preparers.",
      citation: "H.R. 11373 Sec. 2503 (26 U.S.C. § 6695(i)); Pub. 4299",
    });
  } else if (input.bankOwnership === "taxpayer_verified") {
    findings.push({
      severity: "pass",
      code: "BANK_OWNER_OK",
      title: "Client-owned bank account checked",
      detail: "Confirm the routing and account numbers match the client's check or bank app.",
      citation: "26 U.S.C. § 6695(i)",
    });
  } else {
    findings.push({
      severity: "pass",
      code: "NO_DIRECT_DEPOSIT",
      title: "No direct deposit (paper check or balance due)",
      detail: "Double-check the client's mailing address before e-filing.",
      citation: "Form 6729-C Quality Review",
    });
  }

  const changedAfterQr = input.postQrChange !== "none";
  const requiresForm8879Resign = changedAfterQr && !input.form8879Resigned;

  if (requiresForm8879Resign) {
    const whatChanged =
      input.postQrChange === "both_changed"
        ? "bank account and mailing address"
        : input.postQrChange === "bank_changed"
          ? "bank account"
          : "mailing address";
    findings.push({
      severity: "block",
      code: "FORM_8879_RESIGN_REQUIRED",
      title: "Get a new Form 8879 signature first",
      detail: `Because the ${whatChanged} changed after quality review, have a reviewer confirm the change and have the client sign a freshly dated Form 8879 before sending the return.`,
      citation: "Form 8879; Pub. 1345",
    });
  } else if (changedAfterQr && input.form8879Resigned) {
    findings.push({
      severity: "warn",
      code: "FORM_8879_RESIGNED_OK",
      title: "New Form 8879 signed after update",
      detail: "Keep the newly signed Form 8879 and void the earlier copy.",
      citation: "Form 8879; Pub. 1345",
    });
  }

  const canReleaseToQueue = !findings.some((f) => f.severity === "block");
  const statusLine = canReleaseToQueue
    ? "Pre-e-file check: Ready to e-file."
    : "Pre-e-file check: Hold return — fix blocked items first.";
  const handoffNote = [
    statusLine,
    ...findings
      .filter((f) => f.severity !== "pass")
      .map((f) => `- ${f.title}: ${f.detail} (${f.citation})`),
  ].join("\n");

  return {
    canReleaseToQueue,
    requiresForm8879Resign,
    findings,
    handoffNote,
  };
}

// ---------------------------------------------------------------------------
// Tool 2: Balance-Due Hardship, 250% FPL & Pre-File Form 911 OBR Warning
// ---------------------------------------------------------------------------

export type JurisdictionRegion = "contiguous48" | "alaska" | "hawaii";

export interface FplBaseParams {
  fpl100Contiguous: [number, number, number, number];
  fpl100ExtraContiguous: number;
}

export const DEFAULT_FPL_100_BASE: FplBaseParams = {
  fpl100Contiguous: [15_650, 21_150, 26_650, 32_150],
  fpl100ExtraContiguous: 5_500,
};

export interface BalanceDueHardshipInput {
  householdSize: number;
  region: JurisdictionRegion;
  adjustedGrossIncome: number;
  cannotPayLivingExpenses: boolean;
  expectingRefundWithTaxDebt: boolean;
  hasEitc: boolean;
}

export interface HardshipOption {
  id: "installment_waiver" | "ppia" | "cnc" | "oic";
  title: string;
  effectiveTiming: string;
  summary: string;
  citation: string;
}

export interface BalanceDueHardshipResult {
  fpl100: number;
  fpl250Threshold: number;
  percentOfFpl: number;
  atOrBelow250Fpl: boolean;
  showPreFileObrWarning: boolean;
  options: HardshipOption[];
  handoffNote: string;
}

const REGION_MULTIPLIER: Record<JurisdictionRegion, number> = {
  contiguous48: 1,
  alaska: 1.25,
  hawaii: 1.15,
};

export function fpl100Threshold(
  householdSize: number,
  region: JurisdictionRegion,
  params: FplBaseParams = DEFAULT_FPL_100_BASE,
): number {
  const clamped = Math.max(1, Math.min(12, Math.floor(householdSize)));
  const base =
    clamped <= 4
      ? params.fpl100Contiguous[clamped - 1]!
      : params.fpl100Contiguous[3] + (clamped - 4) * params.fpl100ExtraContiguous;
  return Math.round(base * REGION_MULTIPLIER[region]);
}

export function evaluateBalanceDueHardship(
  input: BalanceDueHardshipInput,
  params: FplBaseParams = DEFAULT_FPL_100_BASE,
): BalanceDueHardshipResult {
  const fpl100 = fpl100Threshold(input.householdSize, input.region, params);
  const fpl250Threshold = Math.round(fpl100 * 2.5);
  const agi = Math.max(0, input.adjustedGrossIncome);
  const percentOfFpl = fpl100 > 0 ? Math.round((agi / fpl100) * 1000) / 10 : 0;
  const atOrBelow250Fpl = agi <= fpl250Threshold;
  const showPreFileObrWarning = input.expectingRefundWithTaxDebt && input.cannotPayLivingExpenses;

  const options: HardshipOption[] = [];

  if (atOrBelow250Fpl) {
    options.push({
      id: "installment_waiver",
      title: "Payment plan fee waiver (250% poverty guideline or below)",
      effectiveTiming: "Form 13844 now · $0 fee by law after Dec. 28, 2027",
      summary:
        "The household meets the 250% poverty guideline limit to request a reduced or waived IRS payment plan fee with Form 13844.",
      citation: "H.R. 11373 Sec. 2107 (26 U.S.C. § 6159(f)(2))",
    });
  }

  if (input.cannotPayLivingExpenses || atOrBelow250Fpl) {
    options.push({
      id: "cnc",
      title: "Pause IRS collection for hardship (Currently Not Collectible)",
      effectiveTiming: "Available now · IRS disclosure notice due Dec. 28, 2027",
      summary:
        "Pauses levies and collection calls when basic living costs leave nothing left to pay. Refer to a Low Income Taxpayer Clinic (LITC) to apply.",
      citation: "H.R. 11373 Sec. 2108; Pub. 4134",
    });

    options.push({
      id: "ppia",
      title: "Smaller monthly payment plan (Partial Pay Installment Agreement)",
      effectiveTiming: "Available now · IRS disclosure notice due Dec. 28, 2027",
      summary:
        "Lets a client make affordable monthly payments even if they will not pay off the full debt before the 10-year collection limit ends.",
      citation: "26 U.S.C. § 6159; H.R. 11373 Sec. 2108",
    });

    options.push({
      id: "oic",
      title: "Settle for less than owed (Offer in Compromise, Form 656)",
      effectiveTiming: "Available now · application fee waived at 250% or below",
      summary:
        "Low-income taxpayers pay $0 upfront to apply. Refer to an LITC before submitting Form 656.",
      citation: "26 U.S.C. § 7122(c)(3); Form 656",
    });
  }

  const lines = [
    `Hardship check: Income $${Math.round(agi).toLocaleString("en-US")} (${percentOfFpl}% of poverty guideline; 250% limit ≈ $${fpl250Threshold.toLocaleString("en-US")}).`,
    atOrBelow250Fpl
      ? "At or below 250%: qualifies for payment-plan fee relief (Form 13844 now; $0 fee after Dec. 28, 2027) and LITC help (Pub. 4134)."
      : "Above 250% estimate: look at standard IRS payment plans and adjust Form W-4 withholding if needed.",
  ];
  if (showPreFileObrWarning) {
    lines.push(
      "HOLD BEFORE FILING: Ask TAS (Form 911) for an Offset Bypass Refund BEFORE the IRS processes the return and takes the refund. Automatic EITC bypass (Sec. 2106) does not start until after Dec. 28, 2027.",
    );
  }

  return {
    fpl100,
    fpl250Threshold,
    percentOfFpl,
    atOrBelow250Fpl,
    showPreFileObrWarning,
    options,
    handoffNote: lines.join("\n"),
  };
}

// ---------------------------------------------------------------------------
// Tool 3: IRS Letter Due Dates & Tax Court Flags
// ---------------------------------------------------------------------------

export type NoticeKind =
  | "none"
  | "math_error"
  | "deficiency_90_day"
  | "cdp_lt11_30_day"
  | "refund_claim_12m";

export interface PostFilingCaseInput {
  deficiencyAmount: number | null;
  hasCreditBan: boolean;
  creditBanYears: "2" | "10" | null;
  noticeKind: NoticeKind;
  noticeDateIso: string;
  taxpayerAbroad: boolean;
  asOfIso?: string;
}

export interface CaseFlag {
  severity: "urgent" | "action" | "info";
  title: string;
  detail: string;
  citation: string;
}

export interface NoticeDeadlineInfo {
  label: string;
  daysAllowedLabel: string;
  dueDateIso: string;
  daysRemaining: number;
  isPastDue: boolean;
  statuteNote: string;
}

export interface PostFilingCaseResult {
  flags: CaseFlag[];
  deadline: NoticeDeadlineInfo | null;
  handoffNote: string;
}

function parseIsoUtc(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) {
    return null;
  }
  return d;
}

function formatIsoUtc(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addDaysUtc(d: Date, days: number): Date {
  return new Date(d.getTime() + days * 86_400_000);
}

function addMonthsUtc(d: Date, months: number): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, d.getUTCDate()));
}

export function evaluatePostFilingCase(input: PostFilingCaseInput): PostFilingCaseResult {
  const flags: CaseFlag[] = [];

  if (input.deficiencyAmount !== null && input.deficiencyAmount > 0) {
    if (input.deficiencyAmount <= 100_000) {
      flags.push({
        severity: "action",
        title: "Qualifies for Tax Court Small Tax Case ($100,000 or less)",
        detail: `The disputed amount ($${Math.round(input.deficiencyAmount).toLocaleString("en-US")}) is within the higher $100,000 small-case limit (simpler process, but no appeal). Refer the client to an LITC.`,
        citation: "H.R. 11373 Sec. 2312 (active now)",
      });
    } else {
      flags.push({
        severity: "info",
        title: "Over the $100,000 Small Tax Case limit",
        detail: `Because the amount ($${Math.round(input.deficiencyAmount).toLocaleString("en-US")}) is over $100,000, regular Tax Court rules apply. Refer the client to an LITC or tax attorney.`,
        citation: "26 U.S.C. § 7463 (H.R. 11373 Sec. 2312)",
      });
    }
  }

  if (input.hasCreditBan) {
    const duration = input.creditBanYears === "10" ? "10-year (fraud)" : "2-year";
    flags.push({
      severity: "urgent",
      title: `Immediate Tax Court review for ${duration} EITC/CTC/AOTC credit ban`,
      detail:
        "The Tax Court can now review a 2-year or 10-year credit ban right away instead of making the client wait for a future year. Refer to an LITC right away.",
      citation: "H.R. 11373 Sec. 2305(b) (active now); Sec. 2112 manager sign-off after Dec. 28, 2027",
    });
  }

  let deadline: NoticeDeadlineInfo | null = null;
  const noticeDate = parseIsoUtc(input.noticeDateIso);
  if (input.noticeKind !== "none" && noticeDate) {
    const asOfDate =
      (input.asOfIso ? parseIsoUtc(input.asOfIso) : null) ??
      new Date(Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()));

    const june26_2027 = Date.UTC(2027, 5, 26);
    const dec28_2027 = Date.UTC(2027, 11, 28);

    let dueDate: Date;
    let label = "";
    let daysAllowedLabel = "";
    let statuteNote = "";

    if (input.noticeKind === "math_error") {
      const qualifies120Abroad = input.taxpayerAbroad && noticeDate.getTime() > june26_2027;
      const days = qualifies120Abroad ? 120 : 60;
      dueDate = addDaysUtc(noticeDate, days);
      label = "Math-error letter reply deadline (CP11 / CP12 / CP13)";
      daysAllowedLabel = `${days} days`;
      statuteNote = qualifies120Abroad
        ? "Uses the 120-day limit for letters mailed outside the U.S. after June 26, 2027 (H.R. 11373 Sec. 2203)."
        : input.taxpayerAbroad
          ? "Uses the standard 60-day limit because the 120-day rule for people abroad starts after June 26, 2027."
          : "Ask the IRS to undo the change within 60 days so the client keeps full appeal rights.";
    } else if (input.noticeKind === "deficiency_90_day") {
      const days = input.taxpayerAbroad ? 150 : 90;
      dueDate = addDaysUtc(noticeDate, days);
      label = "Tax Court petition deadline (Notice of Deficiency / CP3219A)";
      daysAllowedLabel = `${days} days`;
      statuteNote =
        "Strict deadline (90 days in the U.S.; 150 days outside the U.S.). Always check the exact date printed on the IRS letter.";
    } else if (input.noticeKind === "cdp_lt11_30_day") {
      dueDate = addDaysUtc(noticeDate, 30);
      label = "Levy notice hearing deadline (LT11 / Letter 1058)";
      daysAllowedLabel = "30 days";
      statuteNote =
        "File Form 12153 within 30 days to keep full appeal and Tax Court rights.";
    } else {
      dueDate = addMonthsUtc(noticeDate, 12);
      label = "12-month IRS refund-claim check (H.R. 11373 Sec. 2603)";
      daysAllowedLabel = "12 months";
      statuteNote =
        noticeDate.getTime() > dec28_2027
          ? "The 12-month IRS refund-claim clock applies to claims filed after Dec. 28, 2027."
          : "For claims filed before Dec. 29, 2027, the 12-month rule is not active yet. Use TAS Form 911 if waiting causes hardship.";
    }

    const daysRemaining = Math.round((dueDate.getTime() - asOfDate.getTime()) / 86_400_000);
    deadline = {
      label,
      daysAllowedLabel,
      dueDateIso: formatIsoUtc(dueDate),
      daysRemaining,
      isPastDue: daysRemaining < 0,
      statuteNote,
    };

    if (daysRemaining <= 14 && daysRemaining >= 0) {
      flags.unshift({
        severity: "urgent",
        title: `Deadline in ${daysRemaining} ${daysRemaining === 1 ? "day" : "days"} (${deadline.dueDateIso})`,
        detail: `Refer the client to an LITC or TAS right away and check the exact date printed on the IRS letter.`,
        citation: "26 U.S.C. § 6213 / § 6330",
      });
    } else if (daysRemaining < 0) {
      flags.unshift({
        severity: "urgent",
        title: `Calculated due date has passed (${deadline.dueDateIso})`,
        detail:
          "Refer to an LITC right away to check weekend extensions, audit reconsideration, or other options.",
        citation: "26 U.S.C. § 7503; H.R. 11373 Sec. 2310",
      });
    }
  }

  const lines = [
    "IRS notice & Tax Court check:",
    ...flags.map((f) => `- ${f.title}: ${f.detail} (${f.citation})`),
    ...(deadline
      ? [
          `- ${deadline.label}: ${deadline.dueDateIso} (${
            deadline.isPastDue
              ? `${Math.abs(deadline.daysRemaining)} days past`
              : `${deadline.daysRemaining} days left`
          })`,
        ]
      : []),
  ];

  return {
    flags,
    deadline,
    handoffNote: lines.join("\n"),
  };
}
