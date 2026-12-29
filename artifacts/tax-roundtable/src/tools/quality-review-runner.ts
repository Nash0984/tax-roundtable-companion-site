export type QrCheckStatus = "pending" | "pass" | "fix" | "na";

export type QrGroup = "Intake and ID" | "Return accuracy" | "Filing and handoff";

export interface QrItem {
  id: string;
  number: number;
  group: QrGroup;
  label: string;
}

export const QR_ITEMS: readonly QrItem[] = [
  {
    id: "photo-id",
    number: 1,
    group: "Intake and ID",
    label: "Reviewer checks photo ID for taxpayer, and spouse on a joint return.",
  },
  {
    id: "cert-scope",
    number: 2,
    group: "Intake and ID",
    label: "Preparer and reviewer hold required certifications and return is in scope.",
  },
  {
    id: "form-13614c-pages",
    number: 3,
    group: "Intake and ID",
    label: "All applicable Form 13614-C questions (pages 1 to 3) are answered and corrections noted.",
  },
  {
    id: "gray-area",
    number: 4,
    group: "Intake and ID",
    label: "Gray certified-volunteer section of Form 13614-C is complete.",
  },
  {
    id: "preparer-comments",
    number: 5,
    group: "Intake and ID",
    label: "Preparer comments on Form 13614-C are reviewed.",
  },
  {
    id: "identity-numbers",
    number: 6,
    group: "Return accuracy",
    label: "Names, addresses, SSNs, ITINs, and EINs match source documents.",
  },
  {
    id: "filing-status",
    number: 7,
    group: "Return accuracy",
    label: "Filing status matches household facts and Pub. 4012 Tab B.",
  },
  {
    id: "dependents",
    number: 8,
    group: "Return accuracy",
    label: "Dependents are verified; dependent-of-another box checked when applicable.",
  },
  {
    id: "all-income",
    number: 9,
    group: "Return accuracy",
    label: "All income from Form 13614-C (with or without a form) is entered accurately.",
  },
  {
    id: "adjustments",
    number: 10,
    group: "Return accuracy",
    label: "Adjustments to income are accurate.",
  },
  {
    id: "deductions",
    number: 11,
    group: "Return accuracy",
    label: "Standard or itemized deduction (plus Schedule 1-A if eligible) is accurate.",
  },
  {
    id: "credits",
    number: 12,
    group: "Return accuracy",
    label: "All credits (including Pub. 4012 / Form 13614-C interview checks for EITC, CTC, AOTC, and HoH) are accurate.",
  },
  {
    id: "aca-health",
    number: 13,
    group: "Return accuracy",
    label: "Health coverage and Form 1095-A / Form 8962 rules checked for each person.",
  },
  {
    id: "withholding",
    number: 14,
    group: "Return accuracy",
    label: "Federal withholding and estimated tax payments match forms and records.",
  },
  {
    id: "bank-details",
    number: 15,
    group: "Filing and handoff",
    label: "Direct deposit or debit routing and account numbers verified against bank paper.",
  },
  {
    id: "return-types",
    number: 16,
    group: "Filing and handoff",
    label: "Federal and state return types (e-file or paper) are correct.",
  },
  {
    id: "sidn",
    number: 17,
    group: "Filing and handoff",
    label: "Site Identification Number (SIDN) is entered and correct.",
  },
  {
    id: "taxpayer-responsibility",
    number: 18,
    group: "Filing and handoff",
    label: "Taxpayer is reminded before signing that they are responsible for the return.",
  },
];

export type QrStatuses = Record<string, QrCheckStatus>;

export function emptyQrStatuses(): QrStatuses {
  return Object.fromEntries(QR_ITEMS.map((item) => [item.id, "pending" as const]));
}

export interface QrSummary {
  total: number;
  passed: number;
  needsFix: number;
  notApplicable: number;
  pending: number;
  readyToSign: boolean;
  fixItems: QrItem[];
  workpaperNote: string;
}

export function summarizeQr(statuses: QrStatuses): QrSummary {
  let passed = 0;
  let needsFix = 0;
  let notApplicable = 0;
  let pending = 0;
  const fixItems: QrItem[] = [];

  for (const item of QR_ITEMS) {
    const status = statuses[item.id] ?? "pending";
    if (status === "pass") passed += 1;
    else if (status === "fix") {
      needsFix += 1;
      fixItems.push(item);
    } else if (status === "na") notApplicable += 1;
    else pending += 1;
  }

  const readyToSign = pending === 0 && needsFix === 0;
  const lines = [
    "Form 6729-C / Pub. 5838 Quality Review (zero PII)",
    `Status: ${readyToSign ? "Ready for taxpayer signature" : "Hold: complete or fix open items before signing"}`,
    `Pass: ${passed} | Needs fix: ${needsFix} | N/A: ${notApplicable} | Pending: ${pending}`,
    ...(fixItems.length > 0
      ? ["Items to fix:", ...fixItems.map((item) => `- #${item.number}: ${item.label}`)]
      : []),
    "Do not add taxpayer names, SSNs, ITINs, or bank numbers.",
  ];

  return {
    total: QR_ITEMS.length,
    passed,
    needsFix,
    notApplicable,
    pending,
    readyToSign,
    fixItems,
    workpaperNote: lines.join("\n"),
  };
}
