import type { IrsLetterRecord, RejectCodeRecord } from "@/lib/site-data";
import { SMALL_WORDS } from "@/tools/small-words";

export type LookupKind = "letter" | "reject";

/** An IRS letter or an e-file reject, in the one shape the lookup page shows. */
export interface LookupEntry {
  key: string;
  kind: LookupKind;
  codes: string[];
  title: string;
  /** Short label beside the code. */
  tag: string;
  urgent: boolean;
  summary: string;
  deadline: string;
  steps: string[];
  papers: string[];
  siteNote: string;
  where: string;
  keywords: string[];
  sources: { label: string; url: string }[];
  verifiedOn: string;
}

export function lookupEntries(letters: IrsLetterRecord[], rejects: RejectCodeRecord[]): LookupEntry[] {
  return [
    ...letters.map((letter) => ({
      ...letter,
      key: letter.id,
      kind: "letter" as const,
      tag: letter.replyNeeded ? "Reply needed" : "Nothing to send now",
      urgent: letter.replyNeeded,
      where: "",
    })),
    ...rejects.map((reject) => ({
      key: reject.code,
      kind: "reject" as const,
      codes: [reject.code],
      title: reject.title,
      tag: reject.category,
      urgent: false,
      summary: reject.summary,
      deadline: "",
      steps: reject.fixSteps,
      papers: reject.relatedForms,
      siteNote: "",
      where: reject.taxslayerPath,
      keywords: [reject.category],
      sources: [{ label: reject.authorityCitation, url: reject.authorityUrl }],
      verifiedOn: reject.verifiedOn,
    })),
  ];
}

const squash = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, "");

/**
 * Finds entries by the code on the paper first, then by words. "cp 75a", "Letter 5071C" and
 * "IND 507" all find their entry, also inside a question, and words such as "refund on hold" search the text.
 */
export function findLettersAndRejects(entries: LookupEntry[], query: string): LookupEntry[] {
  const text = query.trim().toLowerCase();
  if (!text) return entries;
  // Drops words people type before a code: matches "letter 5071C", "notice cp75", "reject IND-507".
  const code = squash(text.replace(/\b(irs|letter|notice|ltr|reject|code|error)\b/g, ""));
  // Needs a digit, so plain words are never read as a code: matches "CP75", rejects "AUDIT".
  if (/\d/.test(code)) {
    const byCode = entries.filter((entry) => entry.codes.some((item) => squash(item).startsWith(code)));
    const exact = byCode.filter((entry) => entry.codes.some((item) => squash(item) === code));
    if (exact.length > 0) return exact;
    if (byCode.length > 0) return byCode;
    // The IRS changes the last two digits from year to year: "F1040-065-04" finds F1040-065-05.
    const base = text.toUpperCase().match(/\b([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*-\d{3})-\d{2}\b/)?.[1];
    const sameRule = base ? entries.filter((entry) => entry.codes.some((item) => item.startsWith(`${base}-`))) : [];
    if (sameRule.length > 0) return sameRule;
  }
  // A code inside a question: "what does cp 2000 mean", "client got 5071 c letter", or "f 8962 070".
  const typed = text.split(/\s+/).map(squash).filter(Boolean);
  const inside = new Set(
    typed.flatMap((word, i) => [
      word,
      word + (typed[i + 1] ?? ""),
      word + (typed[i + 1] ?? "") + (typed[i + 2] ?? ""),
    ]),
  );
  const named = entries.filter((entry) =>
    entry.codes.some((item) => {
      const clean = squash(item);
      if (inside.has(clean)) return true;
      const base = item.toUpperCase().replace(/-\d{2}$/, "");
      return base !== item.toUpperCase() && inside.has(squash(base));
    }),
  );
  if (named.length > 0) return named;

  const all = text.split(/\s+/).map((word) => word.replace(/^[^a-z0-9$]+|[^a-z0-9%]+$/g, "")).filter(Boolean);
  const useful = all.filter((word) => !SMALL_WORDS.has(word));
  const words = useful.length > 0 ? useful : all;
  if (words.length === 0) return [];
  return entries.filter((entry) => {
    const haystack = [
      ...entry.codes,
      entry.title,
      entry.summary,
      entry.deadline,
      entry.siteNote,
      entry.where,
      ...entry.steps,
      ...entry.papers,
      ...entry.keywords,
    ]
      .join(" ")
      .toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

export interface ProofChecklistGroup {
  heading: string;
  items: string[];
}

/** Zero-PII proof categories for common frozen-refund and identity-verification letters. */
export function proofChecklistForEntry(entry: LookupEntry): ProofChecklistGroup[] {
  const codes = new Set(entry.codes.map(squash));
  if (codes.has("CP75") || codes.has("CP75A")) {
    return [
      {
        heading: "Relationship proof (Form 886-H-EIC)",
        items: [
          "Birth certificates showing child and parent names",
          "Marriage certificate, adoption decree, or court placement order",
        ],
      },
      {
        heading: "Residency proof (more than half the year, same address)",
        items: [
          "School, daycare, or medical records showing child name, parent name, address, and dates",
          "Lease, landlord statement, or official letterhead verification if records are missing",
        ],
      },
      {
        heading: "Income and support proof (if requested)",
        items: [
          "Form W-2, Form 1099, bank statements, or signed business income/expense logs",
          "Send copies only, never originals",
        ],
      },
    ];
  }
  if (codes.has("5071C") || codes.has("CP5071") || codes.has("6331C")) {
    return [
      {
        heading: "Identity check pack (online or phone)",
        items: [
          "The 5071C or 6331C letter with the control number",
          "Tax return named in the letter plus prior-year return (if filed)",
          "All W-2 and 1099 income forms for that tax year",
          "Government-issued photo ID (plus phone or webcam for online verification)",
        ],
      },
    ];
  }
  if (codes.has("4883C") || codes.has("6330C")) {
    return [
      {
        heading: "Phone verification pack",
        items: [
          "The 4883C or 6330C letter with the IRS phone number and control number",
          "Tax return named in the letter plus prior-year return (if filed)",
          "All W-2 and 1099 forms so you can confirm amounts asked on the call",
        ],
      },
    ];
  }
  return [];
}

/** True when a notice warrants offering a Low Income Taxpayer Clinic (LITC) warm-handoff sheet. */
export function needsLitcHandoff(entry: LookupEntry): boolean {
  if (entry.kind !== "letter") return false;
  if (entry.urgent) return true;
  return entry.codes.some((raw) => {
    const code = squash(raw);
    return (
      code.startsWith("CP75") ||
      code.startsWith("CP79") ||
      code.startsWith("CP3219") ||
      code.startsWith("CP504") ||
      code === "LT11" ||
      code === "LETTER1058"
    );
  });
}
