import type {
  LiveCorrection,
  LiveGuide,
  TaxParameterRecord,
} from "@/lib/site-data";

export interface MatchedGuideParameter {
  key: string;
  current: TaxParameterRecord;
  prior: TaxParameterRecord | null;
  changeText: string;
  yearlyHistory: { taxYear: number; valueText: string; effectiveFrom: string }[];
}

export interface GuideRevisionEntry {
  id: string;
  date: string;
  kind: "review" | "correction" | "source_change";
  title: string;
  beforeText?: string;
  afterText?: string;
  status?: string;
  sourceUrl?: string;
}

const PUB_PATTERN =
  /\b(?:pub(?:lication)?\.?\s*\d+[a-z-]*|form\s+[a-z0-9-]+|schedule\s+[a-z0-9-]+|rev\.?\s*proc\.?\s*\d{4}-\d+|notice\s+\d{4}-\d+|irc\s*§?\s*\d+[a-z]?|w-\d+[a-z]*|10\d\d[a-z-]*)\b/gi;

const STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "from",
  "into",
  "your",
  "site",
  "what",
  "when",
  "where",
  "which",
  "who",
  "how",
  "tax",
  "year",
  "irs",
  "rule",
  "rules",
  "guide",
  "return",
  "returns",
  "filing",
  "income",
  "amount",
  "limit",
  "credit",
  "deduction",
  "maximum",
  "minimum",
  "per",
  "all",
  "not",
  "are",
  "can",
]);

export function normalizePubToken(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\bpublication\b/g, "pub")
    .replace(/pub\.\s*/g, "pub ")
    .replace(/rev\.\s*proc\.?\s*/g, "rev proc ")
    .replace(/§\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractPublicationTokens(text: string): string[] {
  if (!text) return [];
  const matches = text.match(PUB_PATTERN) ?? [];
  const seen = new Set<string>();
  for (const m of matches) {
    const normalized = normalizePubToken(m);
    if (normalized) seen.add(normalized);
  }
  return [...seen];
}

function guideAllText(guide: LiveGuide): string {
  const parts: string[] = [
    guide.title,
    guide.summary,
    guide.shortAnswer,
    guide.scope,
    guide.sourceLine,
    guide.atYourSite,
    ...guide.references,
    ...guide.keywords,
    ...guide.sources.map((s) => `${s.label} ${s.why}`),
  ];
  for (const section of guide.sections) {
    parts.push(section.heading);
    for (const block of section.blocks) {
      if (block.kind === "paragraph") {
        parts.push(block.text);
      } else if (block.kind === "steps" || block.kind === "bullets") {
        parts.push(...block.items);
      } else if (block.kind === "table") {
        parts.push(block.caption, ...block.columns, ...block.rows.flat());
      }
    }
  }
  return parts.join(" ");
}

const CORRECTION_STATUS_RANK: Record<string, number> = {
  Verified: 3,
  "Source checked": 2,
  Reported: 1,
};

/**
 * Matches active IRS publication corrections against a guide by explicit
 * `relatedGuideSlug` or overlapping publication/form/notice citations.
 */
export function matchGuideCorrections(
  guide: LiveGuide,
  corrections: readonly LiveCorrection[],
): LiveCorrection[] {
  const guidePubTokens = new Set(
    extractPublicationTokens(
      [
        guide.title,
        guide.sourceLine,
        ...guide.references,
        ...guide.keywords,
        ...guide.sources.map((s) => s.label),
      ].join(" "),
    ),
  );

  const matched = corrections.filter((c) => {
    if (!c.showOnSite) return false;
    const yearMatches = !c.taxYear || c.taxYear === guide.taxYear;
    if (c.relatedGuideSlug && c.relatedGuideSlug === guide.slug) return true;
    if (!yearMatches) return false;
    const corrTokens = extractPublicationTokens(`${c.publication} ${c.alsoAffects}`);
    return corrTokens.some((tok) => guidePubTokens.has(tok));
  });

  return matched.toSorted((a, b) => {
    const aSlug = a.relatedGuideSlug === guide.slug ? 1 : 0;
    const bSlug = b.relatedGuideSlug === guide.slug ? 1 : 0;
    if (aSlug !== bSlug) return bSlug - aSlug;
    const aRank = CORRECTION_STATUS_RANK[a.status] ?? 0;
    const bRank = CORRECTION_STATUS_RANK[b.status] ?? 0;
    if (aRank !== bRank) return bRank - aRank;
    return (b.verifiedOn || b.reportedOn || "").localeCompare(a.verifiedOn || a.reportedOn || "");
  });
}

function tokenizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 3 && !STOPWORDS.has(word));
}

export function formatGuideParameterDelta(
  current: TaxParameterRecord,
  prior: TaxParameterRecord | null,
): string {
  if (!prior) return "";
  if (current.valueText === prior.valueText) return "Unchanged";
  if (current.valueNumeric === null || prior.valueNumeric === null) return "Changed";
  const diff = current.valueNumeric - prior.valueNumeric;
  if (diff === 0) return "Unchanged";
  const sign = diff > 0 ? "+" : "-";
  const magnitude = Math.abs(diff).toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (current.valueType === "currency") return `${sign}$${magnitude}`;
  if (current.valueType === "percent") return `${sign}${magnitude} pts`;
  return current.unit.startsWith("cents") ? `${sign}${magnitude} cents` : `${sign}${magnitude}`;
}

const TOPIC_AREA_PARAMETER_HINTS: Record<string, string[]> = {
  "credits-and-deductions": [
    "standard deduction",
    "eitc",
    "child tax",
    "earned income",
    "schedule 1-a",
    "seniors",
    "tips",
    "overtime",
    "savers",
    "education",
    "ltc",
  ],
  "eligibility-and-intake": ["vita", "free file", "schedule c", "filing threshold", "scope"],
  "itin-and-filing-status": ["itin", "w-7", "resident", "ssn", "head of household"],
  "income-and-retirement": [
    "social security",
    "mileage",
    "ira",
    "401(k)",
    "hsa",
    "qbi",
    "capital gain",
    "1099",
  ],
  "dependents-and-students": ["dependent", "qualifying relative", "child tax credit", "education", "aotc", "llc"],
  "operations-and-quality": ["vita", "penalty", "extension", "interest", "irs"],
};

/**
 * Finds the most relevant active `tax_parameters` rows for a guide, paired with
 * their prior-year counterpart for instant statutory verification inside the guide.
 */
export function matchGuideParameters(
  guide: LiveGuide,
  parameters: readonly TaxParameterRecord[],
  limit = 8,
): MatchedGuideParameter[] {
  const fullText = guideAllText(guide);
  const fullLower = fullText.toLowerCase();
  const guidePubTokens = new Set(extractPublicationTokens(fullText));
  const titleKeywordTokens = new Set(
    tokenizeWords(
      `${guide.title} ${guide.summary} ${guide.keywords.join(" ")} ${guide.references.join(" ")}`,
    ),
  );
  const areaHints = TOPIC_AREA_PARAMETER_HINTS[guide.topicArea] ?? [];

  const currentYearRows = parameters.filter((p) => p.taxYear === guide.taxYear);
  const priorByKey = new Map<string, TaxParameterRecord>();
  for (const p of parameters) {
    if (p.taxYear === guide.taxYear - 1) {
      priorByKey.set(p.parameterKey, p);
    }
  }

  const scored: Array<{ score: number; row: MatchedGuideParameter }> = [];

  for (const current of currentYearRows) {
    let score = 0;
    const keyWords = current.parameterKey.replace(/_/g, " ");
    if (fullLower.includes(current.parameterKey.toLowerCase()) || fullLower.includes(keyWords)) {
      score += 10;
    }

    const paramPubTokens = extractPublicationTokens(current.authorityCitation);
    for (const tok of paramPubTokens) {
      if (guidePubTokens.has(tok)) score += 5;
    }

    const labelTokens = tokenizeWords(`${current.label} ${current.topic}`);
    let wordOverlap = 0;
    for (const word of labelTokens) {
      if (titleKeywordTokens.has(word)) {
        wordOverlap += 1;
      } else if (fullLower.includes(word)) {
        score += 1;
      }
    }
    score += wordOverlap * 3;

    const paramHaystack = `${current.label} ${current.topic} ${keyWords}`.toLowerCase();
    for (const hint of areaHints) {
      if (paramHaystack.includes(hint) && fullLower.includes(hint)) {
        score += 4;
      }
    }

    if (score >= 4) {
      const prior = priorByKey.get(current.parameterKey) ?? null;
      const yearlyHistory = parameters
        .filter((p) => p.parameterKey === current.parameterKey)
        .toSorted((a, b) => a.taxYear - b.taxYear)
        .map((p) => ({
          taxYear: p.taxYear,
          valueText: p.valueText,
          effectiveFrom: p.effectiveFrom,
        }));
      scored.push({
        score,
        row: {
          key: current.parameterKey,
          current,
          prior,
          changeText: formatGuideParameterDelta(current, prior),
          yearlyHistory,
        },
      });
    }
  }

  return scored
    .toSorted(
      (a, b) =>
        b.score - a.score ||
        a.row.current.sortOrder - b.row.current.sortOrder ||
        a.row.current.label.localeCompare(b.row.current.label),
    )
    .slice(0, limit)
    .map((entry) => entry.row);
}

/**
 * Maps a guide to the most relevant deterministic rule proof module on `/assistant/?mode=simulator`.
 */
export function suggestSimulatorRuleForGuide(guide: LiveGuide): string | null {
  const haystack = `${guide.slug} ${guide.title} ${guide.keywords.join(" ")}`.toLowerCase();
  if (haystack.includes("scope") || haystack.includes("free file") || haystack.includes("1099")) {
    return "vita_scope";
  }
  if (haystack.includes("earned income") || haystack.includes("eitc")) {
    return "eitc";
  }
  if (haystack.includes("child tax credit") || haystack.includes("itin") || haystack.includes("prwora")) {
    return "ctc";
  }
  if (haystack.includes("standard deduction") || haystack.includes("senior")) {
    return "standard_deduction";
  }
  if (haystack.includes("social security")) {
    return "social_security";
  }
  if (haystack.includes("substantial presence") || haystack.includes("resident") || haystack.includes("f-1")) {
    return "spt_residency";
  }
  if (haystack.includes("poverty") || haystack.includes("penalty") || haystack.includes("currently not collectible")) {
    return "hardship_fpl";
  }
  if (haystack.includes("tax court") || haystack.includes("deficiency") || haystack.includes("cdp")) {
    return "tax_court_post_filing";
  }
  return null;
}

/**
 * Builds a chronological Living Manual revision & errata diff ledger combining
 * guide review metadata, changed source URLs, and matched active pub_corrections.
 */
export function buildGuideRevisionHistory(
  guide: LiveGuide,
  matchedCorrections: readonly LiveCorrection[],
): GuideRevisionEntry[] {
  const entries: GuideRevisionEntry[] = [];
  if (guide.lastReviewedOn) {
    entries.push({
      id: `review-${guide.slug}`,
      date: guide.lastReviewedOn,
      kind: "review",
      title: `Last reviewed for Tax Year ${guide.taxYear}`,
      status: guide.reviewDue ? "Review due" : "Current",
      afterText: guide.nextReviewOn
        ? `Next scheduled review: ${guide.nextReviewOn}`
        : undefined,
    });
  }
  for (const corr of matchedCorrections) {
    entries.push({
      id: `corr-${corr.id}`,
      date: corr.verifiedOn || corr.reportedOn || "",
      kind: "correction",
      title: `${corr.publication}${corr.page ? ` (p. ${corr.page})` : ""}`,
      beforeText: corr.whatIsWrong || undefined,
      afterText: corr.whatToDoInstead || undefined,
      status: corr.status,
      sourceUrl: corr.primarySources[0]?.url,
    });
  }
  for (let i = 0; i < (guide.sourceChangedUrls?.length ?? 0); i += 1) {
    const url = guide.sourceChangedUrls[i]!;
    entries.push({
      id: `src-${i}`,
      date: "",
      kind: "source_change",
      title: "Upstream IRS source update detected",
      sourceUrl: url,
      status: "Check update",
    });
  }
  return entries.toSorted((a, b) => (b.date || "").localeCompare(a.date || ""));
}
