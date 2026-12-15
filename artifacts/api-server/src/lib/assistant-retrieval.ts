import { getNeonPool } from "@workspace/db/neon";
import { assertOutboundHostAllowed, normalizeProviderBaseUrl } from "./llm-provider";
import {
  formatPgVectorLiteral,
  resolveConfiguredEmbeddingProvider,
} from "./embedding-provider";
import type { EvidenceRecord } from "./assistant-verification";

/**
 * Server-side hybrid evidence retrieval across:
 * 1. Live Neon effective-dated tax_parameters
 * 2. Live Neon published guides (with {{param:...}} resolved against tax_parameters)
 * 3. Live Neon verified Pub corrections
 * 4. Live Neon official IRS publication chunks (rag_chunks) via PostgreSQL full-text search
 *    and 768-dimension pgvector cosine similarity (hybrid retrieval with relevance threshold)
 * 5. Optional external benefit-and-tax-rules HTTP API (when RULES_API_BASE_URL is configured)
 */

const WORD = /[a-z0-9$%.,'-]+/g;
const EDGE_MARKS = /^[.,'-]+|[.,'-]+$/g;
const POSSESSIVE = /'s$/;
const SUFFIX = /(ing|ed|es|s)$/;
const STOP_WORDS = new Set([
  "a", "about", "an", "and", "are", "as", "at", "be", "by", "can", "do", "does", "explain",
  "find", "for", "from", "get", "help", "how", "i", "if", "in", "info", "information", "is",
  "it", "me", "my", "need", "of", "on", "or", "please", "question", "should", "tell", "the",
  "to", "want", "what", "when", "where", "which", "with", "you", "your",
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
  vectorSimilarity?: number;
}

export interface AssistantCorpusSummary {
  activeTaxYear: number;
  publishedGuidesCount: number;
  verifiedCorrectionsCount: number;
  taxParametersCount: number;
  ragChunksCount: number;
  embeddedChunksCount: number;
  embeddingProviderConfigured: boolean;
  embeddingModel: string | null;
  pgvectorEnabled: boolean;
  rulesApiConnected: boolean;
  rulesSource: string;
}

const MIN_VECTOR_SIMILARITY = 0.45;

function toIsoDate(value: unknown): string {
  if (!value) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const str = String(value);
  return str.length >= 10 ? str.slice(0, 10) : str;
}

function stripInlineMarkup(text: string): string {
  return text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1").replace(/\s+/g, " ").trim();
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
    .map((word) => word.replace(EDGE_MARKS, ""))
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
  return input.replace(/\{\{([^}]+)\}\}/g, (match, rawToken: string) => {
    const token = rawToken.trim();
    if (token === "active_tax_year") return String(ctx.activeTaxYear);
    if (token === "guide_tax_year") return String(ctx.guideTaxYear);
    if (token === "prior_tax_year") return String(ctx.guideTaxYear - 1);
    if (token.startsWith("param:")) {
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
      if (found !== undefined) return found;
    }
    return match;
  });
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
  similarity?: number;
}

function buildRagChunkCandidate(
  row: RagChunkRow,
  targetYear: number,
  activeTaxYear: number,
  vectorSimilarity?: number,
): CandidateEvidence {
  const pubCode = String(row.pub_code ?? "").trim();
  const rawTitle = String(row.source_title ?? "").trim();
  const title =
    pubCode && !rawTitle.toLowerCase().startsWith(pubCode.toLowerCase())
      ? `${pubCode} — ${rawTitle}`
      : rawTitle || pubCode || "Official IRS Publication";
  const heading = String(row.section_heading ?? "").trim();
  const pageNum = row.page_number !== null && row.page_number !== undefined ? Number(row.page_number) : null;
  const section = pageNum
    ? heading
      ? `${heading} (Page ${pageNum})`
      : `Page ${pageNum}`
    : heading || "Publication excerpt";
  const baseUrl = String(row.source_url ?? "").trim();
  const sourceUrl =
    baseUrl.startsWith("https://") && pageNum && baseUrl.toLowerCase().endsWith(".pdf")
      ? `${baseUrl}#page=${pageNum}`
      : baseUrl;
  const taxYear = row.tax_year !== null && row.tax_year !== undefined ? Number(row.tax_year) : null;
  const boost =
    taxYear === targetYear
      ? 1.15
      : taxYear === null
        ? 1.08
        : taxYear === activeTaxYear
          ? 1.05
          : 0.95;

  return {
    id: `irs_chunk:${String(row.id)}`,
    kind: "irs_publication_chunk",
    title,
    section,
    text: String(row.content ?? "").trim(),
    url: null,
    taxYear,
    effectiveFrom: toIsoDate(row.effective_from) || null,
    asOf: toIsoDate(row.verified_on),
    primarySources: sourceUrl.startsWith("https://")
      ? [{ label: `${pubCode || title}${pageNum ? ` (p. ${pageNum})` : ""}`, url: sourceUrl }]
      : [],
    boost,
    vectorSimilarity,
  };
}

function buildOrTsQuery(question: string): string {
  const tokens = [
    ...new Set(
      (question.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter(
        (token) => token.length >= 2 && !STOP_WORDS.has(token),
      ),
    ),
  ].slice(0, 16);
  return tokens.join(" | ");
}

async function fetchRagChunkCandidates(
  question: string,
  targetYear: number,
  activeTaxYear: number,
): Promise<CandidateEvidence[]> {
  const pool = getNeonPool();
  const byId = new Map<string, CandidateEvidence>();

  // 1. PostgreSQL full-text search (always available, zero external AI dependency)
  // Use an OR-joined tsquery of sanitized query tokens ranked by ts_rank_cd so natural-language
  // questions match official IRS passages even when not every conversational word appears verbatim.
  const orQuery = buildOrTsQuery(question);
  if (orQuery) {
    try {
      const ftsRes = await pool.query<RagChunkRow>(
        `SELECT id, pub_code, source_title, tax_year, section_heading, page_number,
                content, source_url, effective_from, verified_on,
                ts_rank_cd(content_tsv, to_tsquery('english', $1))::float AS similarity
         FROM rag_chunks
         WHERE content_tsv @@ to_tsquery('english', $1)
           AND (tax_year IS NULL OR tax_year = $2 OR tax_year = $3)
         ORDER BY similarity DESC, page_number ASC NULLS LAST
         LIMIT 16`,
        [orQuery, targetYear, activeTaxYear],
      );
      for (const row of ftsRes.rows) {
        const candidate = buildRagChunkCandidate(row, targetYear, activeTaxYear);
        byId.set(candidate.id, candidate);
      }
    } catch {
      // Graceful fallback if rag_chunks is absent in an unmigrated test DB
      return [];
    }
  }

  // 2. pgvector 768-dim cosine similarity search (active when embedding provider + vectors exist)
  let embeddingProvider = null;
  try {
    embeddingProvider = resolveConfiguredEmbeddingProvider();
  } catch {
    embeddingProvider = null;
  }

  if (embeddingProvider) {
    try {
      const queryVector = await embeddingProvider.embed(question);
      const vectorLiteral = formatPgVectorLiteral(queryVector);
      const vecRes = await pool.query<RagChunkRow>(
        `SELECT id, pub_code, source_title, tax_year, section_heading, page_number,
                content, source_url, effective_from, verified_on,
                (1 - (embedding <=> $1::vector))::float AS similarity
         FROM rag_chunks
         WHERE embedding IS NOT NULL
           AND (tax_year IS NULL OR tax_year = $2 OR tax_year = $3)
           AND (1 - (embedding <=> $1::vector)) >= $4
         ORDER BY embedding <=> $1::vector ASC
         LIMIT 12`,
        [vectorLiteral, targetYear, activeTaxYear, MIN_VECTOR_SIMILARITY],
      );
      for (const row of vecRes.rows) {
        const sim = typeof row.similarity === "number" ? row.similarity : 0;
        const candidate = buildRagChunkCandidate(row, targetYear, activeTaxYear, sim);
        const existing = byId.get(candidate.id);
        if (existing) {
          existing.vectorSimilarity = sim;
        } else {
          byId.set(candidate.id, candidate);
        }
      }
    } catch {
      // Degrade cleanly to PostgreSQL FTS + BM25 if embedding provider fails
    }
  }

  return [...byId.values()];
}

export async function getAssistantCorpusSummary(): Promise<AssistantCorpusSummary> {
  const pool = getNeonPool();
  const [seasonRes, guidesRes, correctionsRes, paramsRes, ragRes, extRes] = await Promise.all([
    pool.query(`SELECT tax_year FROM tax_seasons WHERE is_active = true ORDER BY tax_year DESC LIMIT 1`),
    pool.query(`SELECT count(*)::int AS cnt FROM guides WHERE status = 'published'`),
    pool.query(
      `SELECT count(*)::int AS cnt FROM pub_corrections WHERE status = 'Verified' AND show_on_site = true`,
    ),
    pool.query(`SELECT count(*)::int AS cnt FROM tax_parameters WHERE status = 'active'`),
    pool
      .query(
        `SELECT count(*)::int AS total, count(embedding)::int AS embedded FROM rag_chunks`,
      )
      .catch(() => ({ rows: [{ total: 0, embedded: 0 }] })),
    pool
      .query(`SELECT 1 FROM pg_extension WHERE extname = 'vector' LIMIT 1`)
      .catch(() => ({ rows: [] })),
  ]);

  const activeTaxYear = Number(seasonRes.rows[0]?.tax_year ?? new Date().getUTCFullYear());
  const rulesApiBase = getConfiguredRulesApiBaseUrl();
  let embeddingProvider = null;
  try {
    embeddingProvider = resolveConfiguredEmbeddingProvider();
  } catch {
    embeddingProvider = null;
  }

  const ragChunksCount = Number(ragRes.rows[0]?.total ?? 0);
  const embeddedChunksCount = Number(ragRes.rows[0]?.embedded ?? 0);

  return {
    activeTaxYear,
    publishedGuidesCount: Number(guidesRes.rows[0]?.cnt ?? 0),
    verifiedCorrectionsCount: Number(correctionsRes.rows[0]?.cnt ?? 0),
    taxParametersCount: Number(paramsRes.rows[0]?.cnt ?? 0),
    ragChunksCount,
    embeddedChunksCount,
    embeddingProviderConfigured: Boolean(embeddingProvider),
    embeddingModel: embeddingProvider?.model ?? null,
    pgvectorEnabled: extRes.rows.length > 0,
    rulesApiConnected: Boolean(rulesApiBase),
    rulesSource: rulesApiBase
      ? "benefit_and_tax_rules_api+neon_tax_parameters+rag_chunks"
      : ragChunksCount > 0
        ? "neon_tax_parameters_guides_and_irs_pdfs"
        : "neon_tax_parameters_and_guides",
  };
}

export async function retrieveGroundedEvidence(
  question: string,
  requestedTaxYear?: number,
  limit = 6,
): Promise<{ evidence: EvidenceRecord[]; rulesApiConnected: boolean }> {
  const pool = getNeonPool();
  const [seasonRes, paramsRes, guidesRes, correctionsRes, pubsRes] = await Promise.all([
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
    pool
      .query(
        `SELECT id, pub_code, title, tax_year, tag, official_url, note, published_on
         FROM publications
         WHERE is_current = true
         ORDER BY sort_order ASC`,
      )
      .catch(() => ({ rows: [] })),
  ]);

  const activeTaxYear = Number(seasonRes.rows[0]?.tax_year ?? new Date().getUTCFullYear());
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

  for (const row of pubsRes.rows) {
    const pubCode = String(row.pub_code ?? "").trim();
    const title = String(row.title ?? "").trim();
    const note = String(row.note ?? "").trim();
    const tag = String(row.tag ?? "").trim();
    const officialUrl = String(row.official_url ?? "").trim();
    const text = [title, note, tag ? `Category: ${tag}.` : ""].filter(Boolean).join(" — ");
    if (!text) continue;

    candidates.push({
      id: `publication:${String(row.id)}`,
      kind: "publication",
      title: title || pubCode || "Official IRS Publication",
      section: tag || "Forms & desk aids",
      text,
      url: "/files/",
      taxYear: row.tax_year ? Number(row.tax_year) : null,
      effectiveFrom: null,
      asOf: toIsoDate(row.published_on),
      primarySources: officialUrl.startsWith("https://")
        ? [{ label: pubCode || title, url: officialUrl }]
        : [],
      boost: 1.12,
    });
  }

  const targetYear = requestedTaxYear ?? activeTaxYear;
  const ragChunks = await fetchRagChunkCandidates(question, targetYear, activeTaxYear);
  candidates.push(...ragChunks);

  const rulesApiBase = getConfiguredRulesApiBaseUrl();
  if (rulesApiBase) {
    const sharedRules = await fetchSharedRulesCandidates(question, rulesApiBase);
    candidates.push(...sharedRules);
  }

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

  // Hybrid scoring: BM25 lexical score + pgvector cosine similarity (when available)
  // combined via Reciprocal Rank Fusion (RRF, k = 60) scaled by authority/year boost.
  const bm25Scored = docs.map(({ candidate, counts, length }) => {
    const bm25 = queryTerms.reduce((total, term) => {
      const freq = counts.get(term) ?? 0;
      if (freq === 0) return total;
      const df = docFreq.get(term) ?? 0;
      const idf = Math.log(1 + (docs.length - df + 0.5) / (df + 0.5));
      const lenNorm = BM25_K1 * (1 - BM25_B + (BM25_B * length) / avgLen);
      return total + (idf * freq * (BM25_K1 + 1)) / (freq + lenNorm);
    }, 0);
    return { candidate, bm25 };
  });

  const vectorRanked = bm25Scored
    .filter((entry) => typeof entry.candidate.vectorSimilarity === "number")
    .sort((a, b) => (b.candidate.vectorSimilarity ?? 0) - (a.candidate.vectorSimilarity ?? 0));
  const vectorRankById = new Map<string, number>(
    vectorRanked.map((entry, idx) => [entry.candidate.id, idx + 1]),
  );

  const bm25Ranked = [...bm25Scored]
    .filter((entry) => entry.bm25 > 0)
    .sort((a, b) => b.bm25 - a.bm25);
  const bm25RankById = new Map<string, number>(
    bm25Ranked.map((entry, idx) => [entry.candidate.id, idx + 1]),
  );

  const RRF_K = 60;
  const ranked = bm25Scored
    .map(({ candidate, bm25 }) => {
      const hasVectorHit =
        typeof candidate.vectorSimilarity === "number" &&
        candidate.vectorSimilarity >= MIN_VECTOR_SIMILARITY;
      const hasLexicalHit = bm25 * candidate.boost >= 1.1;
      if (!hasLexicalHit && !hasVectorHit) {
        return { candidate, score: 0 };
      }
      const bm25Rank = bm25RankById.get(candidate.id);
      const vectorRank = vectorRankById.get(candidate.id);
      const rrf =
        (bm25Rank ? 1 / (RRF_K + bm25Rank) : 0) +
        (vectorRank ? 1 / (RRF_K + vectorRank) : 0);
      // Scale RRF with authority/year boost and normalized lexical/vector tie-breaker
      const score = (rrf * 100 + bm25 * 0.1 + (candidate.vectorSimilarity ?? 0) * 2) * candidate.boost;
      return { candidate, score };
    })
    .filter((entry) => entry.score > 0)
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
