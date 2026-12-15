import { randomUUID } from "node:crypto";
import { Router, type IRouter, type Response } from "express";
import { z } from "zod";
import { getNeonPool, NeonNotConfiguredError } from "@workspace/db/neon";
import { logger } from "../lib/logger";
import { containsPersonalDetails } from "../lib/privacy";

const router: IRouter = Router();

function toIsoDate(value: unknown): string {
  if (!value) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const str = String(value);
  return str.length >= 10 ? str.slice(0, 10) : str;
}

function toIsoTimestamp(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function handleDbError(res: Response, err: unknown, context: string) {
  if (err instanceof NeonNotConfiguredError) {
    res.status(503).json({
      error: err.message,
      code: err.code,
    });
    return;
  }
  logger.error({ err, context }, "Database request failed");
  res.status(500).json({
    error: "Could not read from the Neon database. Check server logs for details.",
    code: "DB_ERROR",
  });
}

function mapGuideRow(row: Record<string, unknown>) {
  const nextReviewOn = toIsoDate(row.next_review_on);
  const reviewDue = Boolean(row.review_due);
  return {
    slug: String(row.slug),
    title: String(row.title),
    topicArea: String(row.topic_area),
    taxYear: Number(row.tax_year),
    status: String(row.status),
    summary: String(row.summary ?? ""),
    shortAnswer: String(row.short_answer ?? ""),
    scope: String(row.scope ?? ""),
    sourceLine: String(row.source_line ?? ""),
    atYourSite: String(row.at_your_site ?? ""),
    optionsHeading: row.options_heading ? String(row.options_heading) : undefined,
    options: Array.isArray(row.options) ? row.options : [],
    sections: Array.isArray(row.sections) ? row.sections : [],
    sources: Array.isArray(row.sources) ? row.sources : [],
    references: Array.isArray(row.references_list) ? row.references_list.map(String) : [],
    starterSets: Array.isArray(row.starter_sets) ? row.starter_sets.map(String) : [],
    keywords: Array.isArray(row.keywords) ? row.keywords.map(String) : [],
    lastReviewedOn: toIsoDate(row.last_reviewed_on),
    nextReviewOn,
    reviewTrigger: String(row.review_trigger ?? ""),
    reviewDue,
    sourceChangedUrls: Array.isArray(row.source_changed_urls)
      ? row.source_changed_urls.map(String)
      : [],
    helpful: {
      yes: Number(row.helpful_yes ?? 0),
      no: Number(row.helpful_no ?? 0),
    },
  };
}

function mapCorrectionRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    publicationId: row.publication_id ? String(row.publication_id) : null,
    publication: String(row.publication_label),
    taxYear: Number(row.tax_year),
    page: String(row.page),
    alsoAffects: String(row.also_affects ?? ""),
    whatIsWrong: String(row.what_is_wrong),
    whatToDoInstead: String(row.what_to_do_instead),
    relatedGuideSlug: String(row.related_guide_slug ?? ""),
    status: String(row.status),
    showOnSite: Boolean(row.show_on_site),
    verifiedOn: toIsoDate(row.verified_on),
    primarySources: Array.isArray(row.primary_sources) ? row.primary_sources : [],
    reportedBy: String(row.reported_by ?? ""),
    reportedOn: toIsoDate(row.reported_on),
  };
}

function mapPublicationRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    pubCode: String(row.pub_code),
    title: String(row.title),
    taxYear: row.tax_year !== null && row.tax_year !== undefined ? Number(row.tax_year) : null,
    revisionLabel: String(row.revision_label ?? ""),
    publishedOn: toIsoDate(row.published_on),
    tag: String(row.tag),
    isCurrent: Boolean(row.is_current),
    note: String(row.note ?? ""),
    hasDownload: false,
    externalUrl: String(row.official_url),
    contentType: "application/pdf",
    sizeBytes: 0,
  };
}

function mapParameterRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    parameterKey: String(row.parameter_key),
    label: String(row.label),
    jurisdiction: String(row.jurisdiction),
    taxYear: Number(row.tax_year),
    effectiveFrom: toIsoDate(row.effective_from),
    effectiveTo: toIsoDate(row.effective_to) || null,
    valueType: String(row.value_type),
    valueNumeric: row.value_numeric !== null && row.value_numeric !== undefined ? Number(row.value_numeric) : null,
    valueText: String(row.value_text ?? ""),
    unit: String(row.unit ?? ""),
    authorityCitation: String(row.authority_citation),
    authorityUrl: String(row.authority_url ?? ""),
    status: String(row.status),
    verifiedOn: toIsoDate(row.verified_on),
    notes: String(row.notes ?? ""),
  };
}

type ParameterLookup = Map<string, string>;

function buildParameterLookup(
  params: ReturnType<typeof mapParameterRow>[],
): ParameterLookup {
  const map: ParameterLookup = new Map();
  for (const param of params) {
    map.set(`${param.parameterKey}@${param.taxYear}`, param.valueText);
  }
  return map;
}

function resolveString(
  input: string,
  ctx: { activeTaxYear: number; guideTaxYear: number; params: ParameterLookup },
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

function resolveDeep<T>(
  value: T,
  ctx: { activeTaxYear: number; guideTaxYear: number; params: ParameterLookup },
): T {
  if (typeof value === "string") {
    return resolveString(value, ctx) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => resolveDeep(item, ctx)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = resolveDeep(v, ctx);
    }
    return out as T;
  }
  return value;
}

router.get("/site/bootstrap", async (_req, res) => {
  try {
    const pool = getNeonPool();
    const [
      seasonsRes,
      topicsRes,
      starterSetsRes,
      parametersRes,
      publicationsRes,
      guidesRes,
      correctionsRes,
      linksRes,
      promptsRes,
      settingsRes,
      syncRes,
      freshnessRes,
    ] = await Promise.all([
      pool.query(
        `SELECT tax_year, filing_season_year, is_active, season_opens_on, filing_deadline_on, annual_review_on, notes
         FROM tax_seasons
         ORDER BY tax_year DESC`,
      ),
      pool.query(
        `SELECT id, name, description, sort_order
         FROM topic_areas
         WHERE is_active = true
         ORDER BY sort_order ASC, name ASC`,
      ),
      pool.query(
        `SELECT id, label, sort_order
         FROM starter_sets
         WHERE is_active = true
         ORDER BY sort_order ASC, id ASC`,
      ),
      pool.query(
        `SELECT id, parameter_key, label, jurisdiction, tax_year, effective_from, effective_to,
                value_type, value_numeric, value_text, unit, authority_citation, authority_url,
                status, verified_on, notes
         FROM tax_parameters
         WHERE status = 'active'
         ORDER BY tax_year DESC, parameter_key ASC`,
      ),
      pool.query(
        `SELECT id, pub_code, title, tax_year, revision_label, published_on, tag, is_current, official_url, note
         FROM publications
         ORDER BY sort_order ASC, title ASC`,
      ),
      pool.query(
        `SELECT *, (next_review_on IS NOT NULL AND next_review_on <= CURRENT_DATE) AS review_due
         FROM guides
         WHERE status = 'published'
         ORDER BY last_reviewed_on DESC NULLS LAST, title ASC`,
      ),
      pool.query(
        `SELECT *
         FROM pub_corrections
         WHERE show_on_site = true
         ORDER BY tax_year DESC, publication_label ASC, page ASC`,
      ),
      pool.query(
        `SELECT id, kind, title, url, description
         FROM site_links
         WHERE is_active = true
         ORDER BY sort_order ASC, title ASC`,
      ),
      pool.query(
        `SELECT id, placement, label, href, icon_name, sort_order
         FROM site_prompts
         WHERE is_active = true
         ORDER BY placement ASC, sort_order ASC`,
      ),
      pool.query(`SELECT setting_key, value_text FROM site_settings`),
      pool.query(
        `SELECT source_key, source_type, last_attempt_at, last_success_at, last_status
         FROM sync_state`,
      ),
      pool.query(
        `SELECT GREATEST(
           COALESCE((SELECT MAX(last_reviewed_on) FROM guides WHERE status = 'published'), DATE '2000-01-01'),
           COALESCE((SELECT MAX(verified_on) FROM tax_parameters WHERE status = 'active'), DATE '2000-01-01'),
           COALESCE((SELECT MAX(verified_on) FROM pub_corrections WHERE show_on_site = true), DATE '2000-01-01'),
           COALESCE((SELECT MAX(updated_at::date) FROM guides), DATE '2000-01-01')
         ) AS content_as_of`,
      ),
    ]);

    const taxSeasons = seasonsRes.rows.map((row) => ({
      taxYear: Number(row.tax_year),
      filingSeasonYear: Number(row.filing_season_year),
      isActive: Boolean(row.is_active),
      seasonOpensOn: toIsoDate(row.season_opens_on),
      filingDeadlineOn: toIsoDate(row.filing_deadline_on),
      annualReviewOn: toIsoDate(row.annual_review_on),
      notes: String(row.notes ?? ""),
    }));

    const activeSeason = taxSeasons.find((s) => s.isActive) ?? taxSeasons[0] ?? null;
    const activeTaxYear = activeSeason?.taxYear ?? new Date().getFullYear();

    const settings: Record<string, string> = {};
    for (const row of settingsRes.rows) {
      settings[String(row.setting_key)] = String(row.value_text);
    }

    const mappedParameters = parametersRes.rows.map(mapParameterRow);
    const paramLookup = buildParameterLookup(mappedParameters);
    const siteCtx = { activeTaxYear, guideTaxYear: activeTaxYear, params: paramLookup };

    const resolvedGuides = guidesRes.rows.map((row) => {
      const mapped = mapGuideRow(row);
      return resolveDeep(mapped, {
        activeTaxYear,
        guideTaxYear: mapped.taxYear || activeTaxYear,
        params: paramLookup,
      });
    });

    const resolvedCorrections = correctionsRes.rows.map((row) => {
      const mapped = mapCorrectionRow(row);
      return resolveDeep(mapped, {
        activeTaxYear,
        guideTaxYear: mapped.taxYear || activeTaxYear,
        params: paramLookup,
      });
    });

    const resolvedPrompts = promptsRes.rows.map((row) =>
      resolveDeep(
        {
          id: String(row.id),
          placement: String(row.placement),
          label: String(row.label),
          href: String(row.href ?? ""),
          iconName: String(row.icon_name ?? ""),
        },
        siteCtx,
      ),
    );

    const sheetSync = syncRes.rows.find((row) => row.source_type === "sheet_sync");
    const contentAsOf = toIsoDate(freshnessRes.rows[0]?.content_as_of) || new Date().toISOString().slice(0, 10);

    res.json({
      isSample: false,
      source: "neon",
      contentAsOf,
      activeTaxYear,
      taxSeasons,
      topics: topicsRes.rows.map((row) => ({
        id: String(row.id),
        name: String(row.name),
        description: String(row.description ?? ""),
      })),
      starterSets: starterSetsRes.rows.map((row) => ({
        id: String(row.id),
        label: String(row.label),
      })),
      parameters: mappedParameters,
      files: publicationsRes.rows.map(mapPublicationRow),
      guides: resolvedGuides,
      corrections: resolvedCorrections,
      correctionsSync: {
        lastSuccessAt: toIsoTimestamp(sheetSync?.last_success_at),
        lastAttemptAt: toIsoTimestamp(sheetSync?.last_attempt_at),
        lastAttemptSucceeded: sheetSync?.last_status === "ok",
      },
      links: linksRes.rows.map((row) => ({
        id: String(row.id),
        kind: String(row.kind),
        title: String(row.title),
        url: String(row.url),
        description: String(row.description ?? ""),
      })),
      prompts: resolvedPrompts,
      settings,
    });
  } catch (err) {
    handleDbError(res, err, "GET /api/site/bootstrap");
  }
});

router.get("/site/moderator", async (_req, res) => {
  try {
    const pool = getNeonPool();
    const [guidesRes, correctionsRes, signalsRes, suggestionsRes, syncRes, settingsRes] =
      await Promise.all([
        pool.query(
          `SELECT *, (next_review_on IS NOT NULL AND next_review_on <= CURRENT_DATE) AS review_due
           FROM guides
           ORDER BY status ASC, updated_at DESC`,
        ),
        pool.query(
          `SELECT *
           FROM pub_corrections
           ORDER BY reported_on DESC NULLS LAST, updated_at DESC`,
        ),
        pool.query(
          `SELECT month, topic_area, subgroup_name, messages_count, named_references_count, possible_errors_count, top_sub_tags
           FROM topic_signals
           ORDER BY month DESC, messages_count DESC`,
        ),
        pool.query(
          `SELECT id, month, topic_area, message_count, top_sub_tags, named_references, status, draft_outline, created_at
           FROM guide_suggestions
           ORDER BY created_at DESC`,
        ),
        pool.query(
          `SELECT source_key, source_type, target_url, last_attempt_at, last_success_at, last_status, last_error
           FROM sync_state
           ORDER BY source_key ASC`,
        ),
        pool
          .query(
            `SELECT setting_key, value_text, description
             FROM site_settings
             ORDER BY setting_key ASC`,
          )
          .catch(() => ({ rows: [] })),
      ]);

    const allGuides = guidesRes.rows.map(mapGuideRow);
    const publishedGuides = allGuides.filter((g) => g.status === "published");
    const drafts = allGuides.filter((g) => g.status === "draft");
    const guidesNeedingReview = publishedGuides.filter(
      (g) => g.reviewDue || g.sourceChangedUrls.length > 0,
    );

    res.json({
      isSample: false,
      source: "neon",
      publishedGuides,
      drafts,
      guidesNeedingReview,
      corrections: correctionsRes.rows.map(mapCorrectionRow),
      topicSignals: signalsRes.rows.map((row) => ({
        month: String(row.month),
        topicArea: String(row.topic_area),
        subgroupName: String(row.subgroup_name),
        messages: Number(row.messages_count),
        formsAndPublicationsNamed: Number(row.named_references_count),
        possibleGuideErrors: Number(row.possible_errors_count),
        topSubTags: Array.isArray(row.top_sub_tags) ? row.top_sub_tags.map(String) : [],
      })),
      suggestions: suggestionsRes.rows.map((row) => ({
        id: String(row.id),
        month: String(row.month),
        topicArea: String(row.topic_area),
        messageCount: Number(row.message_count),
        topSubTags: Array.isArray(row.top_sub_tags) ? row.top_sub_tags.map(String) : [],
        namedReferences: Array.isArray(row.named_references)
          ? row.named_references.map(String)
          : [],
        status: String(row.status),
        draftOutline: String(row.draft_outline ?? ""),
        createdAt: toIsoTimestamp(row.created_at) ?? "",
      })),
      syncState: syncRes.rows.map((row) => ({
        sourceKey: String(row.source_key),
        sourceType: String(row.source_type),
        targetUrl: String(row.target_url ?? ""),
        lastAttemptAt: toIsoTimestamp(row.last_attempt_at),
        lastSuccessAt: toIsoTimestamp(row.last_success_at),
        lastStatus: String(row.last_status ?? "idle"),
        lastError: String(row.last_error ?? ""),
      })),
      siteSettings: settingsRes.rows.map((row) => ({
        settingKey: String(row.setting_key),
        valueText: String(row.value_text ?? ""),
        description: String(row.description ?? ""),
      })),
    });
  } catch (err) {
    handleDbError(res, err, "GET /api/site/moderator");
  }
});

const parametersQuerySchema = z.object({
  tax_year: z.coerce.number().int().min(2000).max(2100).optional(),
  jurisdiction: z.string().min(1).max(32).optional(),
  parameter_key: z.string().min(1).max(120).optional(),
});

router.get("/parameters", async (req, res) => {
  const parsed = parametersQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid query parameters", details: parsed.error.flatten() });
    return;
  }

  try {
    const pool = getNeonPool();
    const clauses = ["status = 'active'"];
    const values: unknown[] = [];

    if (parsed.data.tax_year !== undefined) {
      values.push(parsed.data.tax_year);
      clauses.push(`tax_year = $${values.length}`);
    }
    if (parsed.data.jurisdiction !== undefined) {
      values.push(parsed.data.jurisdiction);
      clauses.push(`jurisdiction = $${values.length}`);
    }
    if (parsed.data.parameter_key !== undefined) {
      values.push(parsed.data.parameter_key);
      clauses.push(`parameter_key = $${values.length}`);
    }

    const result = await pool.query(
      `SELECT id, parameter_key, label, jurisdiction, tax_year, effective_from, effective_to,
              value_type, value_numeric, value_text, unit, authority_citation, authority_url,
              status, verified_on, notes
       FROM tax_parameters
       WHERE ${clauses.join(" AND ")}
       ORDER BY tax_year DESC, parameter_key ASC`,
      values,
    );

    res.json({ parameters: result.rows.map(mapParameterRow) });
  } catch (err) {
    handleDbError(res, err, "GET /api/parameters");
  }
});

const helpfulBodySchema = z.object({
  helpful: z.boolean(),
});

router.post("/guides/:slug/helpful", async (req, res) => {
  const slug = String(req.params.slug ?? "").trim();
  if (!slug || slug.length > 160) {
    res.status(400).json({ error: "Invalid guide slug." });
    return;
  }

  const parsed = helpfulBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Request body must include { helpful: boolean }." });
    return;
  }

  try {
    const pool = getNeonPool();
    const column = parsed.data.helpful ? "helpful_yes" : "helpful_no";
    const result = await pool.query(
      `UPDATE guides
       SET ${column} = ${column} + 1, updated_at = now()
       WHERE slug = $1 AND status = 'published'
       RETURNING slug, helpful_yes, helpful_no`,
      [slug],
    );

    if (result.rowCount === 0) {
      res.status(404).json({ error: "Published guide not found." });
      return;
    }

    const row = result.rows[0];
    res.json({
      slug: String(row.slug),
      helpful: {
        yes: Number(row.helpful_yes),
        no: Number(row.helpful_no),
      },
    });
  } catch (err) {
    handleDbError(res, err, "POST /api/guides/:slug/helpful");
  }
});

const errataReportSchema = z.object({
  publication: z.string().trim().min(2).max(120),
  page: z.string().trim().max(40).default(""),
  whatIsWrong: z.string().trim().min(5).max(1500),
  primarySourceUrl: z
    .string()
    .trim()
    .max(500)
    .optional()
    .default("")
    .refine(
      (val) => {
        if (!val) return true;
        try {
          return new URL(val).protocol === "https:";
        } catch {
          return false;
        }
      },
      { message: "Primary source URL must be a valid https:// link." },
    ),
});

router.post("/errata/reports", async (req, res) => {
  const parsed = errataReportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Please check the fields and make sure any source URL starts with https://.",
      details: parsed.error.flatten(),
    });
    return;
  }

  const { publication, page, whatIsWrong, primarySourceUrl } = parsed.data;
  if (containsPersonalDetails(`${publication} ${page} ${whatIsWrong} ${primarySourceUrl}`)) {
    res.status(400).json({
      error:
        "Remove any taxpayer ID (SSN, ITIN, EIN), email address, or phone number before submitting.",
      code: "PII_BLOCKED",
    });
    return;
  }

  try {
    const pool = getNeonPool();
    const seasonRes = await pool.query(
      `SELECT tax_year FROM tax_seasons ORDER BY is_active DESC, tax_year DESC LIMIT 1`,
    );
    const activeTaxYear = Number(seasonRes.rows[0]?.tax_year ?? new Date().getFullYear());
    const id = `report-${randomUUID().slice(0, 12)}`;
    const primarySources = primarySourceUrl
      ? [{ label: "Submitted IRS source", url: primarySourceUrl }]
      : [];

    await pool.query(
      `INSERT INTO pub_corrections (
         id, publication_label, tax_year, page, what_is_wrong, what_to_do_instead,
         status, show_on_site, primary_sources, reported_by, reported_on
       ) VALUES ($1, $2, $3, $4, $5, $6, 'Reported', false, $7::jsonb, 'Member form', CURRENT_DATE)`,
      [
        id,
        publication,
        activeTaxYear,
        page || "Not specified",
        whatIsWrong,
        "Pending moderator review against cited IRS source.",
        JSON.stringify(primarySources),
      ],
    );

    res.status(201).json({
      id,
      status: "Reported",
      message: "Report saved to the moderator queue for verification. It will appear on the public page only after a moderator checks the IRS source.",
    });
  } catch (err) {
    handleDbError(res, err, "POST /api/errata/reports");
  }
});

const siteSettingUpdateSchema = z.object({
  settingKey: z.string().regex(/^[a-z][a-z0-9_]{1,60}$/),
  valueText: z.string().trim().min(1).max(500),
});

router.post("/site/settings", async (req, res) => {
  const parsed = siteSettingUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Provide a valid settingKey and non-empty valueText (up to 500 characters).",
      code: "INVALID_SETTING",
    });
    return;
  }

  const { settingKey, valueText } = parsed.data;
  if (settingKey.endsWith("_url") && !valueText.startsWith("https://")) {
    res.status(400).json({
      error: "URL settings must start with https://",
      code: "INVALID_URL",
    });
    return;
  }
  if (settingKey === "dear_brad_mode" && valueText !== "true" && valueText !== "false") {
    res.status(400).json({
      error: "dear_brad_mode must be 'true' or 'false'",
      code: "INVALID_BOOLEAN",
    });
    return;
  }

  try {
    const pool = getNeonPool();
    const updated = await pool.query(
      `UPDATE site_settings
       SET value_text = $2, updated_at = now()
       WHERE setting_key = $1
       RETURNING setting_key, value_text, description`,
      [settingKey, valueText],
    );
    if (updated.rowCount === 0) {
      res.status(404).json({
        error: `Unknown site setting: ${settingKey}`,
        code: "SETTING_NOT_FOUND",
      });
      return;
    }
    const row = updated.rows[0];
    res.json({
      settingKey: String(row.setting_key),
      valueText: String(row.value_text),
      description: String(row.description ?? ""),
    });
  } catch (err) {
    handleDbError(res, err, "POST /api/site/settings");
  }
});

const dearBradBodySchema = z.object({
  enabled: z.boolean(),
});

router.post("/site/settings/dear-brad", async (req, res) => {
  const parsed = dearBradBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "enabled must be a boolean", code: "INVALID_BODY" });
    return;
  }

  try {
    const pool = getNeonPool();
    const enabled = parsed.data.enabled;
    await pool.query(
      `INSERT INTO site_settings (setting_key, value_text, description, updated_at)
       VALUES ('dear_brad_mode', $1, 'When true, displays the Search tab and page as Dear Brad.', now())
       ON CONFLICT (setting_key) DO UPDATE SET
         value_text = EXCLUDED.value_text,
         updated_at = now()`,
      [enabled ? "true" : "false"],
    );
    const labelRes = await pool.query(
      `SELECT value_text FROM site_settings WHERE setting_key = 'search_tab_label' LIMIT 1`,
    );
    const defaultLabel = String(labelRes.rows[0]?.value_text ?? "Search").trim() || "Search";
    res.json({
      enabled,
      label: enabled ? "Dear Brad" : defaultLabel,
    });
  } catch (err) {
    handleDbError(res, err, "POST /api/site/settings/dear-brad");
  }
});

export default router;
