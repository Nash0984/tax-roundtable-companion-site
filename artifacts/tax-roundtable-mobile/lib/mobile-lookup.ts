import type { IrsLetterItem, RejectCodeItem } from "./roundtable-api";

export type MobileLookupKind = "letter" | "reject";

export interface MobileLookupEntry {
  key: string;
  kind: MobileLookupKind;
  codes: string[];
  title: string;
  category: string;
  tag: string;
  urgent: boolean;
  summary: string;
  deadline: string;
  steps: string[];
  papers: string[];
  siteNote: string;
  taxslayerPath: string;
  keywords: string[];
  sources: { label: string; url: string }[];
  verifiedOn: string;
  taxYear?: number;
}

const SMALL_WORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "at",
  "client",
  "code",
  "did",
  "do",
  "does",
  "error",
  "fix",
  "for",
  "get",
  "got",
  "how",
  "i",
  "in",
  "irs",
  "is",
  "letter",
  "ltr",
  "me",
  "mean",
  "my",
  "notice",
  "of",
  "on",
  "reject",
  "the",
  "this",
  "to",
  "today",
  "what",
  "why",
  "with",
]);

const squash = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, "");

export function buildMobileLookupEntries(
  letters: readonly IrsLetterItem[],
  rejectCodes: readonly RejectCodeItem[],
): MobileLookupEntry[] {
  return [
    ...letters.map((letter) => ({
      key: `letter-${letter.id}`,
      kind: "letter" as const,
      codes: letter.codes,
      title: letter.title,
      category: "IRS Letters",
      tag: letter.replyNeeded ? "Reply needed" : "No reply now",
      urgent: letter.replyNeeded,
      summary: letter.summary,
      deadline: letter.deadline,
      steps: letter.steps,
      papers: letter.papers,
      siteNote: letter.siteNote,
      taxslayerPath: "",
      keywords: letter.keywords,
      sources: letter.sources,
      verifiedOn: letter.verifiedOn,
    })),
    ...rejectCodes.map((reject) => ({
      key: `reject-${reject.code}`,
      kind: "reject" as const,
      codes: [reject.code],
      title: reject.title,
      category: reject.category,
      tag: reject.severity === "very-common" ? "Very common" : reject.category,
      urgent: false,
      summary: reject.summary,
      deadline: "",
      steps: reject.fixSteps,
      papers: reject.relatedForms,
      siteNote: "",
      taxslayerPath: reject.taxslayerPath,
      keywords: [reject.category],
      sources: reject.authorityUrl
        ? [{ label: reject.authorityCitation, url: reject.authorityUrl }]
        : [],
      verifiedOn: reject.verifiedOn,
      taxYear: reject.taxYear,
    })),
  ];
}

export function filterMobileLookupEntries(
  entries: readonly MobileLookupEntry[],
  query: string,
  filter: string,
): MobileLookupEntry[] {
  const byFilter = entries.filter((entry) => {
    if (!filter || filter === "all") return true;
    if (filter === "letter") return entry.kind === "letter";
    if (filter === "reject") return entry.kind === "reject";
    return entry.kind === "reject" && entry.category === filter;
  });

  const text = query.trim().toLowerCase();
  if (!text) return byFilter;

  const code = squash(text.replace(/\b(irs|letter|notice|ltr|reject|code|error)\b/g, ""));
  if (/\d/.test(code)) {
    const byCode = byFilter.filter((entry) =>
      entry.codes.some((item) => squash(item).startsWith(code)),
    );
    const exact = byCode.filter((entry) => entry.codes.some((item) => squash(item) === code));
    if (exact.length > 0) return exact;
    if (byCode.length > 0) return byCode;

    const base = text.toUpperCase().match(/\b([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*-\d{3})-\d{2}\b/)?.[1];
    const sameRule = base
      ? byFilter.filter((entry) => entry.codes.some((item) => item.toUpperCase().startsWith(`${base}-`)))
      : [];
    if (sameRule.length > 0) return sameRule;
  }

  const typed = text.split(/\s+/).map(squash).filter(Boolean);
  const inside = new Set(
    typed.flatMap((word, i) => [
      word,
      word + (typed[i + 1] ?? ""),
      word + (typed[i + 1] ?? "") + (typed[i + 2] ?? ""),
    ]),
  );
  const named = byFilter.filter((entry) =>
    entry.codes.some((item) => {
      const upper = item.toUpperCase();
      if (inside.has(squash(upper))) return true;
      const base = upper.replace(/-\d{2}$/, "");
      return base !== upper && inside.has(squash(base));
    }),
  );
  if (named.length > 0) return named;

  const all = text
    .split(/\s+/)
    .map((word) => word.replace(/^[^a-z0-9$]+|[^a-z0-9%]+$/g, ""))
    .filter(Boolean);
  const useful = all.filter((word) => !SMALL_WORDS.has(word));
  const words = useful.length > 0 ? useful : all;
  if (words.length === 0) return [];

  return byFilter.filter((entry) => {
    const haystack = [
      ...entry.codes,
      entry.title,
      entry.summary,
      entry.deadline,
      entry.siteNote,
      entry.taxslayerPath,
      ...entry.steps,
      ...entry.papers,
      ...entry.keywords,
    ]
      .join(" ")
      .toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

export function buildWebToolUrl(baseUrl: string, path: string): string | null {
  if (!path.startsWith("/") || path.startsWith("//")) return null;
  let parsedBase: URL;
  try {
    parsedBase = new URL(baseUrl.trim());
  } catch {
    return null;
  }
  const isHttps = parsedBase.protocol === "https:";
  const isLocalHttp =
    parsedBase.protocol === "http:" &&
    (parsedBase.hostname === "localhost" || parsedBase.hostname === "127.0.0.1");
  if (!isHttps && !isLocalHttp) return null;
  return new URL(path, parsedBase.origin).href;
}
