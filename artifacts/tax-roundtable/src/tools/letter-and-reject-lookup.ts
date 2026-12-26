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
  // A code inside a question: "what does cp 2000 mean" tries CP, CP2000 and 2000MEAN.
  const typed = text.split(/\s+/).map(squash).filter(Boolean);
  const inside = new Set(typed.flatMap((word, i) => [word, word + (typed[i + 1] ?? "")]));
  const named = entries.filter((entry) => entry.codes.some((item) => inside.has(squash(item))));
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
