import { getNeonPool } from "@workspace/db/neon";
import {
  formatPgVector,
  resolveConfiguredEmbeddingProvider,
} from "./embedding-provider";
import { assertOutboundHostAllowed, normalizeProviderBaseUrl } from "./llm-provider";
import type { EvidenceRecord } from "./assistant-verification";

/**
 * Server-side evidence retrieval across:
 * 1. Live Neon effective-dated tax_parameters
 * 2. Live Neon published guides (with {{param:...}} resolved against tax_parameters)
 * 3. Live Neon verified Pub corrections
 * 4. Live Neon official IRS publication & VITA alert passages (rag_chunks: PostgreSQL FTS + pgvector hybrid RRF)
 * 5. Optional external benefit-and-tax-rules HTTP API (when RULES_API_BASE_URL is configured)
 */

const WORD = /[a-z0-9$%.,'-]+/g;
const EDGE_MARK_CHARS = new Set([".", ",", "'", "-"]);
function trimEdgeMarks(word: string): string {
  let start = 0;
  let end = word.length;
  while (start < end && EDGE_MARK_CHARS.has(word[start])) start += 1;
  while (end > start && EDGE_MARK_CHARS.has(word[end - 1])) end -= 1;
  return word.slice(start, end);
}
const POSSESSIVE = /'s$/;
const SUFFIX = /(ing|ed|es|s)$/;
const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "can", "do", "does", "for",
  "from", "how", "i", "if", "in", "is", "it", "my", "of", "on", "or", "should",
  "the", "to", "what", "when", "which", "with", "you", "your",
]);

const BM25_K1 = 1.5;
const BM25_B = 0.75;
const MIN_WORD_LENGTH = 2;
const MIN_STEM_LENGTH = 3;

interface CandidateEvidence {
  id: string;
  kind: EvidenceRecord["kind"];
  title: string;
  section: string;
  text: string;
  url: string | null;
  taxYear: number | null;
  effectiveFrom: string | null;
  asOf: string;
  primarySources: { label: string; url: string }[];
  boost: number;
  floorScore?: number;
}

export interface AssistantCorpusSummary {
  activeTaxYear: number;
  publishedGuidesCount: number;
  verifiedCorrectionsCount: number;
  taxParametersCount: number;
  ragChunksCount: number;
  embeddedChunksCount: number;
  rulesApiConnected: boolean;
  rulesSource: string;
}

function toIsoDate(value: unknown): string {
  if (!value) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const str = String(value);
  return str.length >= 10 ? str.slice(0, 10) : str;
}

function stripInlineMarkup(text: string): string {
  let stripped = "";
  let i = 0;
  while (i < text.length) {
    const openBracket = text.indexOf("[", i);
    if (openBracket === -1) {
      stripped += text.slice(i);
      break;
    }
    const mid = text.indexOf("](", openBracket + 1);
    const closeParen = mid === -1 ? -1 : text.indexOf(")", mid + 2);
    if (mid !== -1 && closeParen !== -1 && mid > openBracket + 1 && closeParen > mid + 2) {
      stripped += text.slice(i, openBracket) + text.slice(openBracket + 1, mid);
      i = closeParen + 1;
    } else {
      stripped += text.slice(i, openBracket + 1);
      i = openBracket + 1;
    }
  }
  return stripped.replace(/\s+/g, " ").trim();
}

function stem(word: string): string {
  const base = word.replace(POSSESSIVE, "");
  const ending = SUFFIX.exec(base)?.[0] ?? "";
  return ending !== "" && base.length - ending.length >= MIN_STEM_LENGTH
    ? base.slice(0, base.length - ending.length)
    : base;
}

export function tokenizeForSearch(text: string): string[] {
  return (text.toLowerCase().match(WORD) ?? [])
    .map(trimEdgeMarks)
    .filter((word) => word.length >= MIN_WORD_LENGTH && !STOP_WORDS.has(word))
    .map(stem);
}

function countTerms(tokens: string[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const token of tokens) {
    map.set(token, (map.get(token) ?? 0) + 1);
  }
  return map;
}

function resolveTemplateTokens(
  input: string,
  ctx: { activeTaxYear: number; guideTaxYear: number; params: Map<string, string> },
): string {
  if (!input.includes("{{")) return input;
  let result = "";
  let i = 0;
  while (i < input.length) {
    const start = input.indexOf("{{", i);
    if (start === -1) {
      result += input.slice(i);
      break;
    }
    const end = input.indexOf("}}", start + 2);
    if (end === -1) {
      result += input.slice(i);
      break;
    }
    result += input.slice(i, start);
    const match = input.slice(start, end + 2);
    const token = input.slice(start + 2, end).trim();
    if (token === "active_tax_year") {
      result += String(ctx.activeTaxYear);
    } else if (token === "guide_tax_year") {
      result += String(ctx.guideTaxYear);
    } else if (token === "prior_tax_year") {
      result += String(ctx.guideTaxYear - 1);
    } else if (token.startsWith("param:")) {
      const rest = token.slice("param:".length);
      const [key, yearSpec] = rest.split("@");
      const targetYear =
        yearSpec === "prior"
          ? ctx.guideTaxYear - 1
          : yearSpec && /^\d{4}$/.test(yearSpec)
            ? Number(yearSpec)
            : ctx.guideTaxYear;
      const found =
        ctx.params.get(`${key}@${targetYear}`) ?? ctx.params.get(`${key}@${ctx.activeTaxYear}`);
      result += found !== undefined ? found : match;
    } else {
      result += match;
    }
    i = end + 2;
  }
  return result;
}

function extractBlockText(block: unknown): string {
  if (!block || typeof block !== "object") return "";
  const rec = block as Record<string, unknown>;
  if (rec.kind === "paragraph" && typeof rec.text === "string") {
    return stripInlineMarkup(rec.text);
  }
  if (rec.kind === "steps" && Array.isArray(rec.items)) {
    return rec.items
      .map((item, idx) => `${idx + 1}. ${stripInlineMarkup(String(item ?? ""))}`)
      .join(" ");
  }
  if (Array.isArray(rec.rows)) {
    const caption = typeof rec.caption === "string" ? stripInlineMarkup(rec.caption) : "";
    const rows = rec.rows.map((row) =>
      Array.isArray(row) ? row.map((cell) => stripInlineMarkup(String(cell ?? ""))).join(": ") : "",
    );
    return [caption, ...rows].filter(Boolean).join(". ");
  }
  return "";
}

function normalizeSources(raw: unknown): { label: string; url: string }[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const rec = entry as Record<string, unknown>;
    const label = typeof rec.label === "string" ? rec.label.trim() : "";
    const url = typeof rec.url === "string" ? rec.url.trim() : "";
    if (!label || !url.startsWith("https://")) return [];
    return [{ label, url }];
  });
}

function getConfiguredRulesApiBaseUrl(): string | null {
  const raw = process.env["RULES_API_BASE_URL"]?.trim();
  if (!raw) return null;
  try {
    const normalized = normalizeProviderBaseUrl(raw);
    const host = new URL(normalized).hostname;
    const configuredAllowlist = (process.env["RULES_API_ALLOWED_HOSTS"] ?? host)
      .split(",")
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean);
    assertOutboundHostAllowed(normalized, configuredAllowlist);
    return normalized;
  } catch {
    return null;
  }
}

async function fetchSharedRulesCandidates(
  question: string,
  baseUrl: string,
): Promise<CandidateEvidence[]> {
  try {
    const query = tokenizeForSearch(question).slice(0, 6).join(" ");
    if (!query) return [];
    const url = `${baseUrl}/v1/rules?q=${encodeURIComponent(query)}&limit=5`;
    const host = new URL(baseUrl).hostname;
    assertOutboundHostAllowed(url, [host]);
    const res = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) return [];
    const payload = (await res.json()) as { rules?: Record<string, unknown>[] };
    const rules = Array.isArray(payload.rules) ? payload.rules : [];
    return rules.flatMap((rule): CandidateEvidence[] => {
      const ruleId = typeof rule.rule_id === "string" ? rule.rule_id : typeof rule.id === "string" ? rule.id : "";
      const summary = typeof rule.summary === "string" ? rule.summary.trim() : "";
      if (!ruleId || !summary) return [];
      const jurisdiction = typeof rule.jurisdiction === "string" ? rule.jurisdiction : "federal";
      const program = typeof rule.program === "string" ? rule.program : "tax";
      return [
        {
          id: `shared_rule:${ruleId}`,
          kind: "shared_rule",
          title: `${program.toUpperCase()} rule (${jurisdiction})`,
          section: ruleId,
          text: summary,
          url: `${baseUrl}/v1/rules/${encodeURIComponent(ruleId)}`,
          taxYear: null,
          effectiveFrom: null,
          asOf: toIsoDate(rule.updated_at) || new Date().toISOString().slice(0, 10),
          primarySources: [],
          boost: 1.35,
        },
      ];
    });
  } catch {
    return [];
  }
}

interface RagChunkRow {
  id: string;
  pub_code: string;
  source_title: string;
  tax_year: number | null;
  section_heading: string;
  page_number: number | null;
  content: string;
  source_url: string;
  effective_from: unknown;
  verified_on: unknown;
  rank_score?: number;
  cosine_sim?: number;
}

function buildSafeOrTsQuery(question: string): string {
  const matches: string[] = question.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const rawTerms = matches.filter(
    (word) => word.length >= MIN_WORD_LENGTH && !STOP_WORDS.has(word),
  );
  const uniqueTerms = [...new Set(rawTerms)].slice(0, 12);
  return uniqueTerms.join(" | ");
}

function ragRowToCandidate(row: RagChunkRow, rrfScore: number, preferredTaxYear: number): CandidateEvidence {
  const pubCode = String(row.pub_code ?? "").trim();
  const sourceTitle = String(row.source_title ?? "").trim();
  const sectionHeading = String(row.section_heading ?? "").trim();
  const pageNumber = row.page_number ? Number(row.page_number) : null;
  const pageSuffix = pageNumber ? ` (p. ${pageNumber})` : "";
  const section = sectionHeading ? `${sectionHeading}${pageSuffix}` : `Passage${pageSuffix}`;
  const title = sourceTitle || pubCode || "Official IRS publication";
  const sourceUrl = String(row.source_url ?? "").trim();
  const sourceLabel = `${pubCode || title}${pageNumber ? `, p. ${pageNumber}` : ""}`;
  const taxYear = row.tax_year ? Number(row.tax_year) : null;
  const yearBoost = taxYear === preferredTaxYear ? 1.15 : 1.05;

  return {
    id: `rag_chunk:${String(row.id)}`,
    kind: "irs_publication",
    title,
    section,
    text: String(row.content ?? "").replace(/\s+/g, " ").trim(),
    url: sourceUrl.startsWith("https://") ? sourceUrl : null,
    taxYear,
    effectiveFrom: toIsoDate(row.effective_from) || null,
    asOf: toIsoDate(row.verified_on),
    primarySources: sourceUrl.startsWith("https://")
      ? [{ label: sourceLabel, url: sourceUrl }]
      : [],
    boost: yearBoost,
    floorScore: rrfScore > 0 ? Math.min(3.5, 1.15 + rrfScore * 60) : undefined,
  };
}

async function retrieveRagChunkCandidates(
  question: string,
  requestedTaxYear: number | undefined,
  activeTaxYear: number,
  embeddedChunksCount: number,
): Promise<CandidateEvidence[]> {
  const pool = getNeonPool();
  const preferredTaxYear = requestedTaxYear ?? activeTaxYear;
  const orTsQuery = buildSafeOrTsQuery(question);

  const ftsPromise = orTsQuery
    ? pool.query<RagChunkRow>(
        `WITH strict_q AS (SELECT websearch_to_tsquery('english', $1) AS q),
              broad_q  AS (SELECT to_tsquery('english', $2) AS q)
         SELECT c.id, c.pub_code, c.source_title, c.tax_year, c.section_heading,
                c.page_number, c.content, c.source_url, c.effective_from, c.verified_on,
                (
                  COALESCE(ts_rank_cd(c.content_tsv, strict_q.q, 32), 0) * 2.5 +
                  COALESCE(ts_rank_cd(c.content_tsv, broad_q.q, 32), 0)
                ) * CASE
                      WHEN c.tax_year = $3 THEN 1.25
                      WHEN c.tax_year IS NULL THEN 1.05
                      ELSE 0.95
                    END AS rank_score
         FROM public.rag_chunks c, strict_q, broad_q
         WHERE (strict_q.q <> ''::tsquery AND c.content_tsv @@ strict_q.q)
            OR c.content_tsv @@ broad_q.q
         ORDER BY rank_score DESC
         LIMIT 12`,
        [question, orTsQuery, preferredTaxYear],
      )
    : Promise.resolve({ rows: [] as RagChunkRow[] });

  const embeddingProvider = embeddedChunksCount > 0 ? resolveConfiguredEmbeddingProvider() : null;
  const vectorPromise = (async (): Promise<RagChunkRow[]> => {
    if (!embeddingProvider) return [];
    try {
      const [queryVector] = await embeddingProvider.embed([question], "query");
      const vecLiteral = formatPgVector(queryVector);
      const res = await pool.query<RagChunkRow>(
        `SELECT id, pub_code, source_title, tax_year, section_heading,
                page_number, content, source_url, effective_from, verified_on,
                1 - (embedding <=> $1::vector) AS cosine_sim
         FROM public.rag_chunks
         WHERE embedding IS NOT NULL
         ORDER BY embedding <=> $1::vector ASC
         LIMIT 12`,
        [vecLiteral],
      );
      return res.rows.filter((row) => Number(row.cosine_sim ?? 0) >= 0.35);
    } catch {
      return [];
    }
  })();

  const [ftsRes, vectorRows] = await Promise.all([ftsPromise, vectorPromise]);
  const ftsRows = ftsRes.rows;

  const rrfScores = new Map<string, { row: RagChunkRow; score: number }>();
  const RRF_K = 60;

  ftsRows.forEach((row, index) => {
    const id = String(row.id);
    const prev = rrfScores.get(id);
    const gain = 1 / (RRF_K + index + 1);
    rrfScores.set(id, { row, score: (prev?.score ?? 0) + gain });
  });

  vectorRows.forEach((row, index) => {
    const id = String(row.id);
    const prev = rrfScores.get(id);
    const gain = 1.15 / (RRF_K + index + 1);
    rrfScores.set(id, { row: prev?.row ?? row, score: (prev?.score ?? 0) + gain });
  });

  return [...rrfScores.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, 10)
    .map(({ row, score }) => ragRowToCandidate(row, score, preferredTaxYear));
}

export async function getAssistantCorpusSummary(): Promise<AssistantCorpusSummary> {
  const pool = getNeonPool();
  const [seasonRes, guidesRes, correctionsRes, paramsRes, ragRes] = await Promise.all([
    pool.query(`SELECT tax_year FROM tax_seasons WHERE is_active = true ORDER BY tax_year DESC LIMIT 1`),
    pool.query(`SELECT count(*)::int AS cnt FROM guides WHERE status = 'published'`),
    pool.query(
      `SELECT count(*)::int AS cnt FROM pub_corrections WHERE status = 'Verified' AND show_on_site = true`,
    ),
    pool.query(`SELECT count(*)::int AS cnt FROM tax_parameters WHERE status = 'active'`),
    pool.query(
      `SELECT count(*)::int AS total_cnt,
              count(*) FILTER (WHERE embedding IS NOT NULL)::int AS embedded_cnt
       FROM public.rag_chunks`,
    ),
  ]);

  const activeTaxYear = Number(seasonRes.rows[0]?.tax_year ?? new Date().getUTCFullYear());
  const rulesApiBase = getConfiguredRulesApiBaseUrl();

  return {
    activeTaxYear,
    publishedGuidesCount: Number(guidesRes.rows[0]?.cnt ?? 0),
    verifiedCorrectionsCount: Number(correctionsRes.rows[0]?.cnt ?? 0),
    taxParametersCount: Number(paramsRes.rows[0]?.cnt ?? 0),
    ragChunksCount: Number(ragRes.rows[0]?.total_cnt ?? 0),
    embeddedChunksCount: Number(ragRes.rows[0]?.embedded_cnt ?? 0),
    rulesApiConnected: Boolean(rulesApiBase),
    rulesSource: rulesApiBase
      ? "benefit_and_tax_rules_api+neon_tax_parameters+irs_rag_chunks"
      : "neon_tax_parameters_guides_and_irs_rag_chunks",
  };
}

export async function retrieveGroundedEvidence(
  question: string,
  requestedTaxYear?: number,
  limit = 6,
): Promise<{ evidence: EvidenceRecord[]; rulesApiConnected: boolean }> {
  const pool = getNeonPool();
  const [seasonRes, paramsRes, guidesRes, correctionsRes, ragStatsRes] = await Promise.all([
    pool.query(`SELECT tax_year FROM tax_seasons WHERE is_active = true ORDER BY tax_year DESC LIMIT 1`),
    pool.query(
      `SELECT id, parameter_key, label, jurisdiction, tax_year, effective_from, effective_to,
              value_text, unit, authority_citation, authority_url, verified_on, notes
       FROM tax_parameters
       WHERE status = 'active'
       ORDER BY tax_year DESC, parameter_key ASC`,
    ),
    pool.query(
      `SELECT slug, title, tax_year, short_answer, scope, at_your_site, options, sections, sources, last_reviewed_on
       FROM guides
       WHERE status = 'published'
       ORDER BY title ASC`,
    ),
    pool.query(
      `SELECT id, publication_label, tax_year, page, what_is_wrong, what_to_do_instead, primary_sources, verified_on
       FROM pub_corrections
       WHERE status = 'Verified' AND show_on_site = true
       ORDER BY verified_on DESC`,
    ),
    pool.query(
      `SELECT count(*) FILTER (WHERE embedding IS NOT NULL)::int AS embedded_cnt
       FROM public.rag_chunks`,
    ),
  ]);

  const activeTaxYear = Number(seasonRes.rows[0]?.tax_year ?? new Date().getUTCFullYear());
  const embeddedChunksCount = Number(ragStatsRes.rows[0]?.embedded_cnt ?? 0);
  const paramLookup = new Map<string, string>();
  const candidates: CandidateEvidence[] = [];

  for (const row of paramsRes.rows) {
    const key = String(row.parameter_key);
    const taxYear = Number(row.tax_year);
    const valueText = String(row.value_text ?? "");
    paramLookup.set(`${key}@${taxYear}`, valueText);

    const citation = String(row.authority_citation ?? "").trim();
    const authorityUrl = String(row.authority_url ?? "").trim();
    const notes = String(row.notes ?? "").trim();
    const effectiveFrom = toIsoDate(row.effective_from) || null;
    const effectiveTo = toIsoDate(row.effective_to) || null;
    const effectiveWindow = effectiveTo
      ? `effective ${effectiveFrom} through ${effectiveTo}`
      : effectiveFrom
        ? `effective ${effectiveFrom}`
        : "";

    const textParts = [
      `${String(row.label)} (Tax Year ${taxYear}, ${String(row.jurisdiction)}): ${valueText}.`,
      effectiveWindow ? `Effective dates: ${effectiveWindow}.` : "",
      citation ? `Authority: ${citation}.` : "",
      notes,
    ].filter(Boolean);

    const yearBoost =
      requestedTaxYear && taxYear === requestedTaxYear
        ? 1.4
        : taxYear === activeTaxYear
          ? 1.25
          : 1.1;

    candidates.push({
      id: `tax_parameter:${String(row.id)}`,
      kind: "tax_parameter",
      title: String(row.label),
      section: `Tax Year ${taxYear} parameter (${key})`,
      text: textParts.join(" "),
      url: null,
      taxYear,
      effectiveFrom,
      asOf: toIsoDate(row.verified_on),
      primarySources:
        citation && authorityUrl.startsWith("https://")
          ? [{ label: citation, url: authorityUrl }]
          : [],
      boost: yearBoost,
    });
  }

  for (const row of guidesRes.rows) {
    const slug = String(row.slug);
    const title = String(row.title);
    const guideTaxYear = Number(row.tax_year);
    const asOf = toIsoDate(row.last_reviewed_on);
    const sources = normalizeSources(row.sources);
    const ctx = { activeTaxYear, guideTaxYear, params: paramLookup };

    const shortText = [row.short_answer, row.scope, row.at_your_site]
      .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
      .map((v) => stripInlineMarkup(resolveTemplateTokens(v, ctx)))
      .join(" ");

    if (shortText) {
      candidates.push({
        id: `guide:${slug}:answer`,
        kind: "guide",
        title,
        section: "Short answer & site scope",
        text: shortText,
        url: `/guides/${slug}/`,
        taxYear: guideTaxYear,
        effectiveFrom: null,
        asOf,
        primarySources: sources,
        boost: 1.05,
      });
    }

    const sections: unknown[] = Array.isArray(row.sections) ? row.sections : [];
    sections.forEach((sec: unknown, index: number) => {
      if (!sec || typeof sec !== "object") return;
      const rec = sec as Record<string, unknown>;
      const heading = typeof rec.heading === "string" ? rec.heading : `Section ${index + 1}`;
      const blocks = Array.isArray(rec.blocks) ? rec.blocks : [];
      const text = blocks
        .map((block) => resolveTemplateTokens(extractBlockText(block), ctx))
        .filter(Boolean)
        .join(" ");
      if (!text) return;
      candidates.push({
        id: `guide:${slug}:${index}`,
        kind: "guide",
        title,
        section: heading,
        text,
        url: `/guides/${slug}/#guide-section-${index}`,
        taxYear: guideTaxYear,
        effectiveFrom: null,
        asOf,
        primarySources: sources,
        boost: 1.0,
      });
    });

    const options: unknown[] = Array.isArray(row.options) ? row.options : [];
    options.forEach((opt: unknown, index: number) => {
      if (!opt || typeof opt !== "object") return;
      const rec = opt as Record<string, unknown>;
      const optTitle = typeof rec.title === "string" ? rec.title : `Option ${index + 1}`;
      const text = [
        rec.bestFor ? `Best for: ${stripInlineMarkup(String(rec.bestFor))}` : "",
        rec.whatToDo ? `What to do: ${stripInlineMarkup(String(rec.whatToDo))}` : "",
        rec.downside ? `Downside: ${stripInlineMarkup(String(rec.downside))}` : "",
      ]
        .filter(Boolean)
        .map((part) => resolveTemplateTokens(part, ctx))
        .join(" ");
      if (!text) return;
      candidates.push({
        id: `guide:${slug}:option-${index}`,
        kind: "guide",
        title,
        section: optTitle,
        text,
        url: `/guides/${slug}/`,
        taxYear: guideTaxYear,
        effectiveFrom: null,
        asOf,
        primarySources: sources,
        boost: 0.95,
      });
    });
  }

  for (const row of correctionsRes.rows) {
    const pub = String(row.publication_label ?? "").trim();
    const page = String(row.page ?? "").trim();
    const whatIsWrong = stripInlineMarkup(String(row.what_is_wrong ?? ""));
    const whatToDoInstead = stripInlineMarkup(String(row.what_to_do_instead ?? ""));
    const text = [
      `${pub} ${page}: ${whatIsWrong}`,
      whatToDoInstead ? `Do this instead: ${whatToDoInstead}` : "",
    ]
      .filter(Boolean)
      .join(" ");
    if (!text) continue;

    candidates.push({
      id: `correction:${String(row.id)}`,
      kind: "correction",
      title: "Verified Pub correction",
      section: `${pub} ${page}`.trim(),
      text,
      url: "/errata/",
      taxYear: row.tax_year ? Number(row.tax_year) : null,
      effectiveFrom: null,
      asOf: toIsoDate(row.verified_on),
      primarySources: normalizeSources(row.primary_sources),
      boost: 1.2,
    });
  }

  const rulesApiBase = getConfiguredRulesApiBaseUrl();
  const [ragCandidates, sharedRules] = await Promise.all([
    retrieveRagChunkCandidates(question, requestedTaxYear, activeTaxYear, embeddedChunksCount),
    rulesApiBase ? fetchSharedRulesCandidates(question, rulesApiBase) : Promise.resolve([]),
  ]);
  candidates.push(...ragCandidates, ...sharedRules);

  const queryTerms = [...new Set(tokenizeForSearch(question))];
  if (queryTerms.length === 0 || candidates.length === 0) {
    return { evidence: [], rulesApiConnected: Boolean(rulesApiBase) };
  }

  const docs = candidates.map((candidate) => {
    const tokens = tokenizeForSearch(`${candidate.title} ${candidate.section} ${candidate.text}`);
    return { candidate, counts: countTerms(tokens), length: tokens.length };
  });

  const avgLen = docs.reduce((sum, doc) => sum + doc.length, 0) / docs.length || 1;
  const docFreq = new Map<string, number>(
    queryTerms.map((term) => [term, docs.filter((doc) => doc.counts.has(term)).length]),
  );

  const ranked = docs
    .map(({ candidate, counts, length }) => {
      const bm25 = queryTerms.reduce((total, term) => {
        const freq = counts.get(term) ?? 0;
        if (freq === 0) return total;
        const df = docFreq.get(term) ?? 0;
        const idf = Math.log(1 + (docs.length - df + 0.5) / (df + 0.5));
        const lenNorm = BM25_K1 * (1 - BM25_B + (BM25_B * length) / avgLen);
        return total + (idf * freq * (BM25_K1 + 1)) / (freq + lenNorm);
      }, 0);
      const bm25Score = bm25 * candidate.boost;
      const score = candidate.floorScore ? Math.max(bm25Score, candidate.floorScore) : bm25Score;
      return { candidate, score };
    })
    .filter((entry) => entry.score >= 1.1)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  const evidence: EvidenceRecord[] = ranked.map(({ candidate }, index) => ({
    label: `S${index + 1}`,
    id: candidate.id,
    kind: candidate.kind,
    title: candidate.title,
    section: candidate.section,
    text: candidate.text,
    url: candidate.url,
    taxYear: candidate.taxYear,
    effectiveFrom: candidate.effectiveFrom,
    asOf: candidate.asOf,
    primarySources: candidate.primarySources,
  }));

  return { evidence, rulesApiConnected: Boolean(rulesApiBase) };
}
