import { randomUUID } from "node:crypto";
import { Router, type IRouter, type Request, type Response } from "express";
import { z } from "zod";
import { getNeonPool, NeonNotConfiguredError } from "@workspace/db/neon";
import { logger } from "../lib/logger";
import {
  isModeratorRole,
  resolvePartnerAccess,
  type PartnerAuthDeps,
} from "../lib/partner-auth";
import { containsPersonalDetails } from "../lib/privacy";
import { invalidateSiteTitleCache } from "../lib/site-title-cache";
import { resolveGuideTemplateTokens } from "../lib/text-utils";
import { syncGroupsIoTopicSignals } from "../lib/groupsio-topic-miner";
import { publicWriteRateLimit } from "../middlewares/rate-limit";


const BOOTSTRAP_CACHE_TTL_MS = 30_000;

type SitePayloadKey = "bootstrap" | "training" | "shell" | "figures" | "lettersAndRejects";

interface SitePayloads {
  bootstrap: Record<string, unknown>;
  training: Record<string, unknown>;
  shell: Record<string, unknown>;
  figures: Record<string, unknown>;
  lettersAndRejects: Record<string, unknown>;
  guidesBySlug: Map<string, Record<string, unknown>>;
}

interface BootstrapCacheEntry {
  expiresAt: number;
  payload?: SitePayloads;
  inflight?: Promise<SitePayloads>;
}

const bootstrapCacheByPool = new WeakMap<object, BootstrapCacheEntry>();

export function invalidateBootstrapCache(pool?: object): void {
  if (pool) {
    bootstrapCacheByPool.delete(pool);
  }
}

function isUndefinedTableError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    String((err as { code?: unknown }).code) === "42P01"
  );
}

const SITE_SETTING_KEYS = [
  "site_title",
  "site_tagline",
  "peer_bar_text",
  "footer_disclaimer",
  "groups_io_url",
  "groups_io_label",
] as const;

const siteSettingsUpdateSchema = z
  .object({
    site_title: z.string().trim().min(1).max(120),
    site_tagline: z.string().trim().max(240),
    peer_bar_text: z.string().trim().min(1).max(1000),
    footer_disclaimer: z.string().trim().min(1).max(1000),
    groups_io_url: z
      .string()
      .trim()
      .url()
      .max(2048)
      .refine((value) => {
        try {
          const url = new URL(value);
          return url.protocol === "https:" && Boolean(url.hostname) && !url.username && !url.password;
        } catch {
          return false;
        }
      }, "Groups.io link must be a valid HTTPS URL."),
    groups_io_label: z.string().trim().max(160),
  })
  .strict();

export type SiteSettings = z.infer<typeof siteSettingsUpdateSchema>;

function mapSiteSettings(rows: Record<string, unknown>[]): SiteSettings {
  const values = new Map(rows.map((row) => [String(row.setting_key), String(row.value_text ?? "")]));
  return {
    site_title: values.get("site_title") ?? "",
    site_tagline: values.get("site_tagline") ?? "",
    peer_bar_text: values.get("peer_bar_text") ?? "",
    footer_disclaimer: values.get("footer_disclaimer") ?? "",
    groups_io_url: values.get("groups_io_url") ?? "",
    groups_io_label: values.get("groups_io_label") ?? "",
  };
}

async function requireSiteModerator(
  req: Request,
  res: Response,
  pool: ReturnType<typeof getNeonPool>,
  authDeps?: PartnerAuthDeps,
): Promise<boolean> {
  const access = await resolvePartnerAccess(req, pool, authDeps);
  if (!access.authenticated || !access.userId) {
    res.status(401).json({
      error: "Sign in with a verified moderator account to manage volunteer reference content.",
      code: "UNAUTHORIZED",
    });
    return false;
  }
  if (!access.verifiedMember || !isModeratorRole(access.role)) {
    res.status(403).json({
      error: "Verified moderator access is required to manage volunteer reference content.",
      code: "MODERATOR_REQUIRED",
    });
    return false;
  }
  return true;
}

export function createSiteSettingsRouter(
  deps: {
    getPool?: typeof getNeonPool;
    authDeps?: PartnerAuthDeps;
  } = {},
): IRouter {
  const settingsRouter: IRouter = Router();
  const resolvePool = deps.getPool ?? getNeonPool;

  settingsRouter.get("/site/settings", async (req, res): Promise<void> => {
    try {
      const pool = resolvePool();
      if (!(await requireSiteModerator(req, res, pool, deps.authDeps))) return;
      const result = await pool.query(
        `SELECT setting_key, value_text
         FROM site_settings
         WHERE setting_key = ANY($1::text[])`,
        [SITE_SETTING_KEYS],
      );
      res.json(mapSiteSettings(result.rows));
    } catch (err) {
      handleDbError(res, err, "GET /api/site/settings");
    }
  });

  settingsRouter.put("/site/settings", async (req, res): Promise<void> => {
    try {
      const pool = resolvePool();
      if (!(await requireSiteModerator(req, res, pool, deps.authDeps))) return;

      const parsed = siteSettingsUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: "Enter all required site text and a valid HTTPS Groups.io link.",
          code: "INVALID_SITE_SETTINGS",
          details: parsed.error.flatten(),
        });
        return;
      }

      const entries = Object.entries(parsed.data);
      const result = await pool.query(
        `INSERT INTO site_settings (setting_key, value_text)
         SELECT incoming.setting_key, incoming.value_text
         FROM unnest($1::text[], $2::text[]) AS incoming(setting_key, value_text)
         ON CONFLICT (setting_key) DO UPDATE
           SET value_text = EXCLUDED.value_text,
               updated_at = now()
         RETURNING setting_key, value_text`,
        [entries.map(([key]) => key), entries.map(([, value]) => value)],
      );
      invalidateBootstrapCache(pool);
      invalidateSiteTitleCache();
      res.json(mapSiteSettings(result.rows));
    } catch (err) {
      handleDbError(res, err, "PUT /api/site/settings");
    }
  });

  return settingsRouter;
}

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
    error: "The live reference service could not complete this request. Try again shortly.",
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

function toGuideSummary(guide: ReturnType<typeof mapGuideRow>) {
  return {
    slug: guide.slug,
    title: guide.title,
    topicArea: guide.topicArea,
    taxYear: guide.taxYear,
    status: guide.status,
    summary: guide.summary,
    references: guide.references,
    starterSets: guide.starterSets,
    keywords: guide.keywords,
    lastReviewedOn: guide.lastReviewedOn,
    nextReviewOn: guide.nextReviewOn,
    reviewDue: guide.reviewDue,
    sourceChangedUrls: guide.sourceChangedUrls,
    helpful: guide.helpful,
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
    topic: String(row.topic ?? ""),
    sortOrder: Number(row.sort_order ?? 0),
  };
}

function mapRejectCodeRow(row: Record<string, unknown>) {
  return {
    code: String(row.code),
    title: String(row.title),
    category: String(row.category),
    severity: String(row.severity ?? "common"),
    summary: String(row.summary ?? ""),
    fixSteps: Array.isArray(row.fix_steps) ? row.fix_steps.map(String) : [],
    taxslayerPath: String(row.taxslayer_path ?? ""),
    authorityCitation: String(row.authority_citation ?? ""),
    authorityUrl: String(row.authority_url ?? ""),
    relatedForms: Array.isArray(row.related_forms) ? row.related_forms.map(String) : [],
    taxYear: Number(row.tax_year ?? 2026),
    verifiedOn: toIsoDate(row.verified_on),
  };
}

function mapAdminRejectCodeRow(row: Record<string, unknown>) {
  return {
    ...mapRejectCodeRow(row),
    isActive: Boolean(row.is_active ?? true),
    updatedAt: toIsoTimestamp(row.updated_at),
  };
}

const rejectCodeInputSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Enter a reject code (for example IND-031-04).")
    .max(40)
    .transform((v) => v.toUpperCase())
    .refine(
      (v) => /^[A-Z0-9][A-Z0-9-]{1,39}$/.test(v),
      "Reject code can contain only letters, numbers, and hyphens.",
    ),
  title: z.string().trim().min(3, "Enter a clear title.").max(200),
  category: z.string().trim().min(2, "Enter a category.").max(80),
  severity: z.enum(["very-common", "common", "situational"]).default("common"),
  summary: z.string().trim().min(5, "Enter a brief summary.").max(1200),
  fixSteps: z
    .array(z.string().trim().min(2).max(500))
    .min(1, "Include at least one fix step.")
    .max(15),
  taxslayerPath: z.string().trim().max(300).default(""),
  authorityCitation: z.string().trim().min(2, "Enter an IRS source citation.").max(200),
  authorityUrl: z
    .string()
    .trim()
    .max(1000)
    .default("")
    .refine((value) => {
      if (!value) return true;
      try {
        const url = new URL(value);
        return url.protocol === "https:" && Boolean(url.hostname) && !url.username && !url.password;
      } catch {
        return false;
      }
    }, "Authority URL must be a valid https:// link."),
  relatedForms: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  taxYear: z.coerce.number().int().min(2000).max(2100),
  verifiedOn: z
    .string()
    .trim()
    .refine(
      (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(`${v}T00:00:00Z`).getTime()),
      "Enter a valid verification date (YYYY-MM-DD).",
    ),
  isActive: z.boolean().default(true),
});

const HOT_TOPICS_SQL = `
  WITH recent_months AS (
    SELECT DISTINCT month
    FROM topic_signals
    ORDER BY month DESC
    LIMIT 6
  )
  SELECT
    ts.topic_area AS topic_area_id,
    COALESCE(ta.name, ts.topic_area) AS topic_name,
    COALESCE(ta.description, '') AS topic_description,
    MAX(ts.month) AS latest_month,
    SUM(ts.messages_count)::int AS messages_count,
    SUM(ts.possible_errors_count)::int AS possible_errors_count,
    ARRAY(
      SELECT DISTINCT tag
      FROM topic_signals t2, UNNEST(t2.top_sub_tags) AS tag
      WHERE t2.topic_area = ts.topic_area AND t2.month IN (SELECT month FROM recent_months)
      LIMIT 6
    ) AS top_sub_tags,
    ARRAY(
      SELECT ref
      FROM guide_suggestions gs, UNNEST(gs.named_references) AS ref
      WHERE gs.topic_area = ts.topic_area
      GROUP BY ref
      ORDER BY COUNT(*) DESC, ref ASC
      LIMIT 6
    ) AS named_references
  FROM topic_signals ts
  LEFT JOIN topic_areas ta ON ta.id = ts.topic_area
  WHERE ts.month IN (SELECT month FROM recent_months)
  GROUP BY ts.topic_area, ta.name, ta.description
  ORDER BY SUM(ts.messages_count) DESC
  LIMIT 6
`;

function mapHotTopicRow(row: Record<string, unknown>) {
  return {
    topicAreaId: String(row.topic_area_id),
    topicName: String(row.topic_name),
    topicDescription: String(row.topic_description ?? ""),
    latestMonth: String(row.latest_month ?? ""),
    messagesCount: Number(row.messages_count ?? 0),
    possibleErrorsCount: Number(row.possible_errors_count ?? 0),
    topSubTags: Array.isArray(row.top_sub_tags) ? row.top_sub_tags.map(String) : [],
    namedReferences: Array.isArray(row.named_references) ? row.named_references.map(String) : [],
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

const resolveString = resolveGuideTemplateTokens;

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

export interface SiteContentRouterDeps {
  getPool?: () => ReturnType<typeof getNeonPool>;
  authDeps?: PartnerAuthDeps;
}

const homeTaskOrderSchema = z.object({
  taskIds: z
    .array(z.string().trim().min(1, "Task ID cannot be empty.").max(120))
    .min(1, "Provide at least one homepage task.")
    .max(100),
});

function mapHomeTaskRow(
  row: Record<string, unknown>,
  ctx: { activeTaxYear: number; guideTaxYear: number; params: ParameterLookup },
) {
  return resolveDeep(
    {
      id: String(row.id),
      label: String(row.label),
      href: String(row.href ?? ""),
      iconName: String(row.icon_name ?? ""),
      sortOrder: Number(row.sort_order ?? 0),
    },
    ctx,
  );
}

async function loadSitePayloads(
  pool: ReturnType<typeof getNeonPool>,
): Promise<SitePayloads> {
  const [
    seasonsRes,
    topicsRes,
    starterSetsRes,
    parametersRes,
    publicationsRes,
    guidesRes,
    correctionsRes,
    linksRes,
    trainingStepsRes,
    trainingTracksRes,
    promptsRes,
    settingsRes,
    syncRes,
    freshnessRes,
    trainingRolesRes,
    rejectCodesRes,
    lettersRes,
    synonymsRes,
    hotTopicsRes,
  ] = await Promise.all([
    pool.query(
      `SELECT tax_year, filing_season_year, is_active, season_opens_on, filing_deadline_on, annual_review_on, notes
       FROM tax_seasons
       ORDER BY tax_year DESC`,
    ),
    pool.query(
      `SELECT topic_area.id, topic_area.name, topic_area.description,
              COALESCE(to_jsonb(topic_area)->>'section', 'tax_prep_reference') AS section,
              topic_area.sort_order
       FROM topic_areas AS topic_area
       WHERE topic_area.is_active = true
       ORDER BY topic_area.sort_order ASC, topic_area.name ASC`,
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
              status, verified_on, notes,
              COALESCE(topic, 'Other numbers') AS topic, COALESCE(sort_order, 99999) AS sort_order
       FROM tax_parameters
       LEFT JOIN tax_number_topics USING (parameter_key)
       WHERE status = 'active'
       ORDER BY tax_year DESC, sort_order ASC, parameter_key ASC`,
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
      `SELECT site_link.id, site_link.kind, site_link.title, site_link.url, site_link.description,
              COALESCE(to_jsonb(site_link)->>'source_type', 'other') AS source_type,
              COALESCE(source_type_ref.label, to_jsonb(site_link)->>'source_type', 'other') AS source_label,
              COALESCE(to_jsonb(site_link)->>'topic', 'general') AS topic,
              NULLIF(to_jsonb(site_link)->>'tax_year', '')::integer AS tax_year,
              COALESCE((to_jsonb(site_link)->>'is_core_training_reference')::boolean, false) AS is_core_training_reference
       FROM site_links AS site_link
       LEFT JOIN training_source_types AS source_type_ref
         ON source_type_ref.id = COALESCE(to_jsonb(site_link)->>'source_type', 'other')
       WHERE site_link.is_active = true
       ORDER BY site_link.sort_order ASC, site_link.title ASC`,
    ),
    pool.query(
      `SELECT step.id, step.title, step.description,
              COALESCE(to_jsonb(step)->>'topic', 'general') AS topic,
              COALESCE(to_jsonb(step)->>'stage', 'task-learning') AS stage,
              COALESCE(stage_ref.label, to_jsonb(step)->>'stage', 'task-learning') AS stage_label,
              COALESCE((to_jsonb(step)->>'is_universal')::boolean, false) AS is_universal,
              NULLIF(to_jsonb(step)->>'tax_year', '')::integer AS tax_year,
              COALESCE(
                json_agg(
                  json_build_object(
                    'id', link.id,
                    'title', link.title,
                    'url', link.url,
                    'description', link.description,
                    'sourceType', COALESCE(to_jsonb(link)->>'source_type', 'other'),
                    'sourceLabel', COALESCE(link_source_ref.label, to_jsonb(link)->>'source_type', 'other'),
                    'topic', COALESCE(to_jsonb(link)->>'topic', 'general'),
                    'taxYear', NULLIF(to_jsonb(link)->>'tax_year', '')::integer
                  )
                  ORDER BY step_resource.sort_order, link.title
                ) FILTER (WHERE link.id IS NOT NULL),
                '[]'::json
              ) AS resources
       FROM training_steps AS step
       LEFT JOIN training_stages AS stage_ref
         ON stage_ref.id = COALESCE(to_jsonb(step)->>'stage', 'task-learning')
       LEFT JOIN training_step_resources AS step_resource ON step_resource.step_id = step.id
       LEFT JOIN site_links AS link
         ON link.id = step_resource.site_link_id AND link.is_active = true
       LEFT JOIN training_source_types AS link_source_ref
         ON link_source_ref.id = COALESCE(to_jsonb(link)->>'source_type', 'other')
       WHERE step.is_active = true
       GROUP BY step.id, stage_ref.label
       ORDER BY step.sort_order ASC, step.id ASC`,
    ),
    pool.query(
      `SELECT id, kicker, title, description, guide_label, guide_href
       FROM training_tracks
       WHERE is_active = true
       ORDER BY sort_order ASC, id ASC`,
    ),
    pool.query(
      `SELECT id, placement, label, href, icon_name, sort_order
       FROM site_prompts
       WHERE is_active = true
       ORDER BY placement ASC, sort_order ASC, id ASC`,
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
          COALESCE((SELECT MAX(updated_at::date) FROM guides), DATE '2000-01-01'),
          COALESCE((SELECT MAX(updated_at::date) FROM training_steps), DATE '2000-01-01'),
          COALESCE((SELECT MAX(updated_at::date) FROM training_tracks), DATE '2000-01-01'),
          COALESCE((SELECT MAX(updated_at::date) FROM site_links), DATE '2000-01-01')
       ) AS content_as_of`,
    ),
    pool
      .query(
        `SELECT role.id, role.title, role.duties, role.certification_guidance,
                role.guide_label, role.guide_href,
                ARRAY(
                  SELECT role_step.step_id
                  FROM training_role_steps AS role_step
                  JOIN training_steps AS step ON step.id = role_step.step_id
                  WHERE role_step.role_id = role.id AND step.is_active = true
                  ORDER BY role_step.sort_order, step.sort_order, step.id
                ) AS step_ids,
                COALESCE(
                  (
                    SELECT json_agg(
                      json_build_object(
                        'id', link.id,
                        'title', link.title,
                        'url', link.url,
                        'description', link.description,
                        'sourceType', COALESCE(to_jsonb(link)->>'source_type', 'other'),
                        'sourceLabel', COALESCE(link_source_ref.label, to_jsonb(link)->>'source_type', 'other'),
                        'topic', COALESCE(to_jsonb(link)->>'topic', 'general'),
                        'taxYear', NULLIF(to_jsonb(link)->>'tax_year', '')::integer
                      )
                      ORDER BY role_resource.sort_order, link.title
                    )
                    FROM training_role_resources AS role_resource
                    JOIN site_links AS link
                      ON link.id = role_resource.site_link_id AND link.is_active = true
                    LEFT JOIN training_source_types AS link_source_ref
                      ON link_source_ref.id = COALESCE(to_jsonb(link)->>'source_type', 'other')
                    WHERE role_resource.role_id = role.id
                  ),
                  '[]'::json
                ) AS resources
         FROM training_roles AS role
         WHERE role.is_active = true
         ORDER BY role.sort_order, role.id`,
      )
      .catch((err) => {
        if (isUndefinedTableError(err)) return { rows: [] };
        throw err;
      }),
    pool
      .query(
        `SELECT code, title, category, severity, summary, fix_steps, taxslayer_path,
                authority_citation, authority_url, related_forms, tax_year, verified_on
         FROM efile_reject_codes
         WHERE is_active = true
         ORDER BY CASE severity WHEN 'very-common' THEN 0 WHEN 'common' THEN 1 ELSE 2 END, code ASC`,
      )
      .catch(() => ({ rows: [] })),
    pool.query(
      `SELECT id, codes, title, summary, reply_needed, deadline, steps, papers, site_note,
              keywords, sources, verified_on
       FROM irs_letters
       WHERE is_active = true
       ORDER BY sort_order ASC, id ASC`,
    ),
    pool.query(`SELECT phrase, means FROM search_synonyms ORDER BY phrase`),
    pool.query(HOT_TOPICS_SQL).catch(() => ({ rows: [] })),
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
        sortOrder: Number(row.sort_order ?? 0),
      },
      siteCtx,
    ),
  );

  const sheetSync = syncRes.rows.find((row) => row.source_type === "sheet_sync");
  const contentAsOf = toIsoDate(freshnessRes.rows[0]?.content_as_of) || new Date().toISOString().slice(0, 10);

  const trainingSteps = trainingStepsRes.rows.map((row) => {
    let resources: unknown[] = [];
    if (Array.isArray(row.resources)) {
      resources = row.resources;
    } else if (typeof row.resources === "string") {
      try {
        const parsed: unknown = JSON.parse(row.resources);
        if (Array.isArray(parsed)) resources = parsed;
      } catch {
        resources = [];
      }
    }

    return {
      id: String(row.id),
      title: String(row.title),
      description: String(row.description ?? ""),
      topic: String(row.topic ?? "general"),
      stage: String(row.stage ?? "task-learning"),
      stageLabel: String(row.stage_label ?? row.stage ?? "task-learning"),
      isUniversal: Boolean(row.is_universal),
      taxYear: row.tax_year !== null && row.tax_year !== undefined ? Number(row.tax_year) : null,
      resources: resources
        .filter((resource): resource is Record<string, unknown> =>
          Boolean(resource && typeof resource === "object"),
        )
        .map((resource) => ({
          id: String(resource.id ?? ""),
          title: String(resource.title ?? ""),
          url: String(resource.url ?? ""),
          description: String(resource.description ?? ""),
          sourceType: String(resource.sourceType ?? "other"),
          sourceLabel: String(resource.sourceLabel ?? resource.sourceType ?? "other"),
          topic: String(resource.topic ?? "general"),
          taxYear:
            resource.taxYear !== null && resource.taxYear !== undefined
              ? Number(resource.taxYear)
              : null,
        })),
    };
  });
  const trainingStepsById = new Map(trainingSteps.map((step) => [step.id, step]));

  const training = {
    trainingSteps,
    trainingReady: trainingRolesRes.rows.length > 0,
    trainingRoles: trainingRolesRes.rows.map((row) => {
      let resources: unknown[] = [];
      if (Array.isArray(row.resources)) {
        resources = row.resources;
      } else if (typeof row.resources === "string") {
        try {
          const parsed: unknown = JSON.parse(row.resources);
          if (Array.isArray(parsed)) resources = parsed;
        } catch {
          resources = [];
        }
      }

      const roleResources = resources
        .filter((resource): resource is Record<string, unknown> =>
          Boolean(resource && typeof resource === "object"),
        )
        .map((resource) => ({
          id: String(resource.id ?? ""),
          title: String(resource.title ?? ""),
          url: String(resource.url ?? ""),
          description: String(resource.description ?? ""),
          sourceType: String(resource.sourceType ?? "other"),
          sourceLabel: String(resource.sourceLabel ?? resource.sourceType ?? "other"),
          topic: String(resource.topic ?? "general"),
          taxYear:
            resource.taxYear !== null && resource.taxYear !== undefined
              ? Number(resource.taxYear)
              : null,
        }));
      const stepIds: string[] = Array.isArray(row.step_ids) ? row.step_ids.map(String) : [];
      return {
        id: String(row.id),
        title: String(row.title),
        duties: String(row.duties ?? ""),
        certificationGuidance: String(row.certification_guidance ?? ""),
        guideLabel: String(row.guide_label ?? ""),
        guideHref: String(row.guide_href ?? ""),
        steps: stepIds
          .map((stepId: string) => trainingStepsById.get(stepId))
          .filter((step): step is NonNullable<typeof step> => step !== undefined),
        resources: roleResources,
      };
    }),
    trainingTracks: trainingTracksRes.rows.map((row) => ({
      id: String(row.id),
      kicker: String(row.kicker ?? ""),
      title: String(row.title),
      description: String(row.description ?? ""),
      guideLabel: String(row.guide_label ?? ""),
      guideHref: String(row.guide_href ?? ""),
    })),
  };

  const topics = topicsRes.rows.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    description: String(row.description ?? ""),
    section: String(row.section ?? "tax_prep_reference"),
  }));
  const starterSets = starterSetsRes.rows.map((row) => ({
    id: String(row.id),
    label: String(row.label),
  }));
  const files = publicationsRes.rows.map(mapPublicationRow);
  const correctionsSync = {
    lastSuccessAt: toIsoTimestamp(sheetSync?.last_success_at),
    lastAttemptAt: toIsoTimestamp(sheetSync?.last_attempt_at),
    lastAttemptSucceeded: sheetSync?.last_status === "ok",
  };
  const links = linksRes.rows.map((row) => ({
    id: String(row.id),
    kind: String(row.kind),
    title: String(row.title),
    url: String(row.url),
    description: String(row.description ?? ""),
    sourceType: String(row.source_type ?? "other"),
    sourceLabel: String(row.source_label ?? row.source_type ?? "other"),
    topic: String(row.topic ?? "general"),
    taxYear: row.tax_year !== null && row.tax_year !== undefined ? Number(row.tax_year) : null,
    isCoreTrainingReference: Boolean(row.is_core_training_reference),
  }));
  const trainingRoleOptions = trainingRolesRes.rows.map((row) => ({
    id: String(row.id),
    title: String(row.title),
  }));
  const rejectCodes = rejectCodesRes.rows.map(mapRejectCodeRow);
  const letters = lettersRes.rows.map((row) => ({
    id: String(row.id),
    codes: row.codes,
    title: String(row.title),
    summary: String(row.summary),
    replyNeeded: Boolean(row.reply_needed),
    deadline: String(row.deadline),
    steps: row.steps,
    papers: row.papers,
    siteNote: String(row.site_note),
    keywords: row.keywords,
    sources: row.sources,
    verifiedOn: toIsoDate(row.verified_on),
  }));
  const searchSynonyms = synonymsRes.rows.map((row) => ({
    phrase: String(row.phrase),
    means: row.means,
  }));
  const hotTopics = hotTopicsRes.rows.map(mapHotTopicRow);

  const bootstrap = {
    isSample: false,
    source: "cloud_sql",
    contentAsOf,
    activeTaxYear,
    taxSeasons,
    topics,
    starterSets,
    parameters: mappedParameters,
    files,
    guides: resolvedGuides,
    corrections: resolvedCorrections,
    correctionsSync,
    links,
    trainingRoleOptions,
    prompts: resolvedPrompts,
    settings,
    rejectCodes,
    letters,
    searchSynonyms,
    hotTopics,
  };

  const shell = {
    isSample: false,
    source: "cloud_sql",
    contentAsOf,
    activeTaxYear,
    taxSeasons,
    topics,
    starterSets,
    files,
    guides: resolvedGuides.map(toGuideSummary),
    corrections: resolvedCorrections,
    correctionsSync,
    links,
    trainingRoleOptions,
    prompts: resolvedPrompts,
    settings,
  };

  const figures = {
    parameters: mappedParameters,
    searchSynonyms,
  };

  const lettersAndRejects = {
    letters,
    rejectCodes,
  };

  const guidesBySlug = new Map(resolvedGuides.map((guide) => [guide.slug, guide]));

  return { bootstrap, training, shell, figures, lettersAndRejects, guidesBySlug };
}

async function getSitePayloads(pool: ReturnType<typeof getNeonPool>): Promise<SitePayloads> {
  const existing = bootstrapCacheByPool.get(pool);
  if (existing?.payload && existing.expiresAt > Date.now()) return existing.payload;

  let inflight = existing?.inflight;
  if (!inflight) {
    inflight = loadSitePayloads(pool);
    bootstrapCacheByPool.set(pool, { expiresAt: 0, inflight });
  }

  try {
    const payload = await inflight;
    bootstrapCacheByPool.set(pool, {
      expiresAt: Date.now() + BOOTSTRAP_CACHE_TTL_MS,
      payload,
    });
    return payload;
  } catch (err) {
    if (bootstrapCacheByPool.get(pool)?.inflight === inflight) {
      bootstrapCacheByPool.delete(pool);
    }
    throw err;
  }
}

export function createSiteContentRouter(deps: SiteContentRouterDeps = {}): IRouter {
  const router: IRouter = Router();
  const resolvePool = () => (deps.getPool ? deps.getPool() : getNeonPool());

async function sendSitePayload(res: Response, part: SitePayloadKey): Promise<void> {
  try {
    const pool = resolvePool();
    const payloads = await getSitePayloads(pool);
    res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=120");
    res.json(payloads[part]);
  } catch (err) {
    handleDbError(res, err, `GET /api/site/${part}`);
  }
}

router.get("/site/bootstrap", (_req, res) => sendSitePayload(res, "bootstrap"));

// Lightweight initial payload for the web app; heavier slices load on demand from the same cache.
router.get("/site/shell", (_req, res) => sendSitePayload(res, "shell"));
router.get("/site/figures", (_req, res) => sendSitePayload(res, "figures"));
router.get("/site/letters-and-rejects", (_req, res) => sendSitePayload(res, "lettersAndRejects"));

// Training steps and role paths are large and only the training page needs them.
router.get("/site/training", (_req, res) => sendSitePayload(res, "training"));

router.get("/guides/:slug", async (req, res) => {
  const slug = String(req.params.slug ?? "").trim();
  if (!slug || slug.length > 160) {
    res.status(400).json({
      error: "Invalid guide slug.",
      code: "INVALID_GUIDE_SLUG",
    });
    return;
  }
  try {
    const payloads = await getSitePayloads(resolvePool());
    const guide = payloads.guidesBySlug.get(slug);
    if (!guide) {
      res.status(404).json({
        error: "Published guide not found.",
        code: "GUIDE_NOT_FOUND",
      });
      return;
    }
    res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=120");
    res.json({ guide });
  } catch (err) {
    handleDbError(res, err, "GET /api/guides/:slug");
  }
});

router.get("/reject-codes", async (req, res) => {
  try {
    const pool = resolvePool();
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const category = typeof req.query.category === "string" ? req.query.category.trim() : "";
    const conditions: string[] = ["is_active = true"];
    const values: unknown[] = [];

    if (category) {
      values.push(category);
      conditions.push(`category = $${values.length}`);
    }
    if (q) {
      values.push(`%${q}%`);
      const p = `$${values.length}`;
      conditions.push(
        `(code ILIKE ${p} OR title ILIKE ${p} OR summary ILIKE ${p} OR taxslayer_path ILIKE ${p} OR array_to_string(related_forms, ' ') ILIKE ${p})`,
      );
    }

    const result = await pool.query(
      `SELECT code, title, category, severity, summary, fix_steps, taxslayer_path,
              authority_citation, authority_url, related_forms, tax_year, verified_on
       FROM efile_reject_codes
       WHERE ${conditions.join(" AND ")}
       ORDER BY CASE severity WHEN 'very-common' THEN 0 WHEN 'common' THEN 1 ELSE 2 END, code ASC`,
      values,
    );
    res.json({ rejectCodes: result.rows.map(mapRejectCodeRow) });
  } catch (err) {
    handleDbError(res, err, "GET /api/reject-codes");
  }
});

router.get("/handouts", async (_req, res) => {
  try {
    const result = await resolvePool().query(
      `SELECT id, title, audience, summary, volunteer_note, intro, sections, sources, reviewed_on
       FROM handouts
       WHERE is_active = true
       ORDER BY sort_order ASC, id ASC`,
    );
    res.json({
      handouts: result.rows.map((row) => ({
        id: String(row.id),
        title: String(row.title),
        audience: String(row.audience),
        summary: String(row.summary),
        volunteerNote: String(row.volunteer_note ?? ""),
        intro: String(row.intro ?? ""),
        sections: row.sections,
        sources: row.sources,
        reviewedOn: toIsoDate(row.reviewed_on),
      })),
    });
  } catch (err) {
    handleDbError(res, err, "GET /api/handouts");
  }
});

router.get("/immigration-statuses", async (_req, res) => {
  try {
    const result = await resolvePool().query(
      `SELECT id, name, documents, codes, code_families, refunded_part, note,
              authority_citation, authority_url, verified_on
       FROM immigration_statuses
       WHERE is_active = true
       ORDER BY sort_order ASC, id ASC`,
    );
    res.json({
      statuses: result.rows.map((row) => ({
        id: String(row.id),
        name: String(row.name),
        documents: String(row.documents),
        codes: row.codes,
        codeFamilies: row.code_families,
        refundedPart: String(row.refunded_part),
        note: String(row.note),
        authorityCitation: String(row.authority_citation),
        authorityUrl: String(row.authority_url),
        verifiedOn: toIsoDate(row.verified_on),
      })),
    });
  } catch (err) {
    handleDbError(res, err, "GET /api/immigration-statuses");
  }
});

router.get("/tipped-occupations", async (_req, res) => {
  try {
    const result = await resolvePool().query(
      `SELECT code, category, title, description, examples, soc_codes,
              authority_citation, authority_url, verified_on
       FROM tipped_occupations
       WHERE is_active = true
       ORDER BY sort_order ASC, code ASC`,
    );
    res.setHeader("Cache-Control", "public, max-age=300");
    res.json({
      occupations: result.rows.map((row) => ({
        code: String(row.code),
        category: String(row.category),
        title: String(row.title),
        description: String(row.description),
        examples: String(row.examples ?? ""),
        socCodes: String(row.soc_codes ?? ""),
        authorityCitation: String(row.authority_citation),
        authorityUrl: String(row.authority_url),
        verifiedOn: toIsoDate(row.verified_on),
      })),
    });
  } catch (err) {
    handleDbError(res, err, "GET /api/tipped-occupations");
  }
});

router.get("/pages", async (_req, res) => {
  try {
    const result = await resolvePool().query(
      `SELECT id, title, intro, sections, updated_on
       FROM site_pages
       WHERE is_active = true
       ORDER BY sort_order ASC, id ASC`,
    );
    res.json({
      pages: result.rows.map((row) => ({
        id: String(row.id),
        title: String(row.title),
        intro: String(row.intro),
        sections: row.sections,
        updatedOn: toIsoDate(row.updated_on),
      })),
    });
  } catch (err) {
    handleDbError(res, err, "GET /api/pages");
  }
});

router.get("/hot-topics", async (_req, res) => {
  try {
    const pool = resolvePool();
    const result = await pool.query(HOT_TOPICS_SQL);
    res.json({ hotTopics: result.rows.map(mapHotTopicRow) });
  } catch (err) {
    handleDbError(res, err, "GET /api/hot-topics");
  }
});

router.get("/site/moderator", async (req, res) => {
  try {
    const pool = resolvePool();
    const access = await resolvePartnerAccess(req, pool, deps.authDeps);
    if (!access.authenticated || !access.userId) {
      res.status(401).json({
        error: "Sign in with a moderator account to view the moderator desk.",
        code: "UNAUTHORIZED",
      });
      return;
    }
    if (!access.verifiedMember || !isModeratorRole(access.role)) {
      res.status(403).json({
        error: "Moderator access is required to view the moderator desk.",
        code: "MODERATOR_REQUIRED",
      });
      return;
    }

    const [guidesRes, correctionsRes, signalsRes, suggestionsRes, syncRes, homeTasksRes, seasonRes] =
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
         ORDER BY month DESC, message_count DESC, topic_area ASC`,
      ),
      pool.query(
        `SELECT source_key, source_type, target_url, last_attempt_at, last_success_at, last_status, last_error
         FROM sync_state
         ORDER BY source_key ASC`,
      ),
      pool.query(
        `SELECT id, label, href, icon_name, sort_order
         FROM site_prompts
         WHERE placement = 'home_task' AND is_active = true
         ORDER BY sort_order ASC, id ASC`,
      ),
      pool.query(
        `SELECT tax_year
         FROM tax_seasons
         ORDER BY is_active DESC, tax_year DESC
         LIMIT 1`,
      ),
    ]);

    const activeTaxYear = Number(seasonRes.rows[0]?.tax_year ?? new Date().getFullYear());
    const taskCtx = { activeTaxYear, guideTaxYear: activeTaxYear, params: new Map<string, string>() };

    const allGuides = guidesRes.rows.map(mapGuideRow);
    const publishedGuides = allGuides.filter((g) => g.status === "published");
    const drafts = allGuides.filter((g) => g.status === "draft");
    const guidesNeedingReview = publishedGuides.filter(
      (g) => g.reviewDue || g.sourceChangedUrls.length > 0,
    );

    res.json({
      isSample: false,
      source: "cloud_sql",
      publishedGuides,
      drafts,
      guidesNeedingReview,
      corrections: correctionsRes.rows.map(mapCorrectionRow),
      homeTasks: homeTasksRes.rows.map((row) => mapHomeTaskRow(row, taskCtx)),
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
    res.status(400).json({
      error: "Invalid query parameters",
      code: "INVALID_QUERY_PARAMETERS",
      details: parsed.error.flatten(),
    });
    return;
  }

  try {
    const pool = resolvePool();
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
              status, verified_on, notes,
              COALESCE(topic, 'Other numbers') AS topic, COALESCE(sort_order, 99999) AS sort_order
       FROM tax_parameters
       LEFT JOIN tax_number_topics USING (parameter_key)
       WHERE ${clauses.join(" AND ")}
       ORDER BY tax_year DESC, sort_order ASC, parameter_key ASC`,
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

router.post("/guides/:slug/helpful", publicWriteRateLimit, async (req, res) => {
  const slug = String(req.params.slug ?? "").trim();
  if (!slug || slug.length > 160) {
    res.status(400).json({
      error: "Invalid guide slug.",
      code: "INVALID_GUIDE_SLUG",
    });
    return;
  }

  const parsed = helpfulBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Request body must include { helpful: boolean }.",
      code: "INVALID_REQUEST_BODY",
    });
    return;
  }

  try {
    const pool = resolvePool();
    const column = parsed.data.helpful ? "helpful_yes" : "helpful_no";
    const result = await pool.query(
      `UPDATE guides
       SET ${column} = ${column} + 1, updated_at = now()
       WHERE slug = $1 AND status = 'published'
       RETURNING slug, helpful_yes, helpful_no`,
      [slug],
    );

    if (result.rowCount === 0) {
      res.status(404).json({
        error: "Published guide not found.",
        code: "GUIDE_NOT_FOUND",
      });
      return;
    }

    const row = result.rows[0];
    invalidateBootstrapCache(pool);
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

router.post("/errata/reports", publicWriteRateLimit, async (req, res) => {
  const parsed = errataReportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Please check the fields and make sure any source URL starts with https://.",
      code: "INVALID_ERRATA_REPORT",
      details: parsed.error.flatten(),
    });
    return;
  }

  const { publication, page, whatIsWrong, primarySourceUrl } = parsed.data;
  if (containsPersonalDetails(`${publication} ${page} ${whatIsWrong} ${primarySourceUrl}`)) {
    res.status(400).json({
      error:
        "A common taxpayer-ID, email, or phone pattern was flagged. Remove all taxpayer and client details; this filter does not reliably identify names, addresses, or every sensitive detail.",
      code: "PII_BLOCKED",
    });
    return;
  }

  try {
    const pool = resolvePool();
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

    invalidateBootstrapCache(pool);
    res.status(201).json({
      id,
      status: "Reported",
      message: "Report saved to the moderator queue for verification. It will appear on the public page only after a moderator checks the IRS source.",
    });
  } catch (err) {
    handleDbError(res, err, "POST /api/errata/reports");
  }
});

router.put("/admin/home-tasks/order", async (req, res) => {
  try {
    const pool = resolvePool();
    const access = await resolvePartnerAccess(req, pool, deps.authDeps);
    if (!access.authenticated || !access.userId) {
      res.status(401).json({
        error: "Sign in with a moderator account to reorder homepage tasks.",
        code: "UNAUTHORIZED",
      });
      return;
    }
    if (!access.verifiedMember || !isModeratorRole(access.role)) {
      res.status(403).json({
        error: "Moderator access is required to reorder homepage tasks.",
        code: "MODERATOR_REQUIRED",
      });
      return;
    }

    const parsed = homeTaskOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "Provide an ordered list of active homepage task IDs.",
        code: "INVALID_HOME_TASK_ORDER",
        details: parsed.error.flatten(),
      });
      return;
    }

    const { taskIds } = parsed.data;
    if (new Set(taskIds).size !== taskIds.length) {
      res.status(400).json({
        error: "Task order cannot contain duplicate task IDs.",
        code: "INVALID_HOME_TASK_ORDER",
      });
      return;
    }

    const [existingRes, seasonRes] = await Promise.all([
      pool.query(
        `SELECT id
         FROM site_prompts
         WHERE placement = 'home_task' AND is_active = true
         ORDER BY sort_order ASC, id ASC`,
      ),
      pool.query(
        `SELECT tax_year
         FROM tax_seasons
         ORDER BY is_active DESC, tax_year DESC
         LIMIT 1`,
      ),
    ]);

    const activeIds = existingRes.rows.map((row) => String(row.id));
    const activeIdSet = new Set(activeIds);
    const matchesExactly =
      activeIds.length === taskIds.length && taskIds.every((id) => activeIdSet.has(id));

    if (!matchesExactly) {
      res.status(400).json({
        error: "Task order must include every active homepage task exactly once.",
        code: "INVALID_HOME_TASK_ORDER",
      });
      return;
    }

    const updateRes = await pool.query(
      `UPDATE site_prompts AS prompt
       SET sort_order = ordered.position::integer,
           updated_at = now()
       FROM unnest($1::text[]) WITH ORDINALITY AS ordered(id, position)
       WHERE prompt.id = ordered.id
         AND prompt.placement = 'home_task'
         AND prompt.is_active = true
       RETURNING prompt.id, prompt.label, prompt.href, prompt.icon_name, prompt.sort_order`,
      [taskIds],
    );

    const activeTaxYear = Number(seasonRes.rows[0]?.tax_year ?? new Date().getFullYear());
    const taskCtx = { activeTaxYear, guideTaxYear: activeTaxYear, params: new Map<string, string>() };
    const homeTasks = updateRes.rows
      .map((row) => mapHomeTaskRow(row, taskCtx))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));

    invalidateBootstrapCache(pool);
    res.json({ homeTasks });
  } catch (err) {
    handleDbError(res, err, "PUT /api/admin/home-tasks/order");
  }
});

router.get("/admin/reject-codes", async (req, res) => {
  try {
    const pool = resolvePool();
    if (!(await requireSiteModerator(req, res, pool, deps.authDeps))) return;

    const [codesRes, seasonsRes] = await Promise.all([
      pool.query(
        `SELECT code, title, category, severity, summary, fix_steps, taxslayer_path,
                authority_citation, authority_url, related_forms, tax_year, verified_on,
                is_active, updated_at
         FROM efile_reject_codes
         ORDER BY is_active DESC,
                  CASE severity WHEN 'very-common' THEN 0 WHEN 'common' THEN 1 ELSE 2 END,
                  code ASC`,
      ),
      pool.query(`SELECT tax_year FROM tax_seasons ORDER BY is_active DESC, tax_year DESC`),
    ]);

    res.json({
      taxYears: seasonsRes.rows.map((r) => Number(r.tax_year)),
      rejectCodes: codesRes.rows.map(mapAdminRejectCodeRow),
    });
  } catch (err) {
    handleDbError(res, err, "GET /api/admin/reject-codes");
  }
});

router.post("/admin/reject-codes", async (req, res) => {
  try {
    const pool = resolvePool();
    if (!(await requireSiteModerator(req, res, pool, deps.authDeps))) return;

    const parsed = rejectCodeInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "Check the reject code fields and ensure any authority URL uses https://.",
        code: "INVALID_REJECT_CODE",
        details: parsed.error.flatten(),
      });
      return;
    }

    const d = parsed.data;
    if (
      containsPersonalDetails(
        `${d.code} ${d.title} ${d.summary} ${d.taxslayerPath} ${d.fixSteps.join(" ")} ${d.authorityCitation}`,
      )
    ) {
      res.status(400).json({
        error: "Remove any taxpayer ID, email, or phone number before saving.",
        code: "PII_BLOCKED",
      });
      return;
    }

    const result = await pool.query(
      `INSERT INTO efile_reject_codes (
         code, title, category, severity, summary, fix_steps, taxslayer_path,
         authority_citation, authority_url, related_forms, tax_year, verified_on, is_active, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, now())
       RETURNING code, title, category, severity, summary, fix_steps, taxslayer_path,
                 authority_citation, authority_url, related_forms, tax_year, verified_on,
                 is_active, updated_at`,
      [
        d.code,
        d.title,
        d.category,
        d.severity,
        d.summary,
        d.fixSteps,
        d.taxslayerPath,
        d.authorityCitation,
        d.authorityUrl,
        d.relatedForms,
        d.taxYear,
        d.verifiedOn,
        d.isActive,
      ],
    );

    invalidateBootstrapCache(pool);
    res.status(201).json(mapAdminRejectCodeRow(result.rows[0]));
  } catch (err) {
    const pgCode = typeof err === "object" && err && "code" in err ? String((err as { code?: unknown }).code) : "";
    if (pgCode === "23505") {
      res.status(409).json({
        error: "That reject code already exists. Edit the existing entry instead.",
        code: "DUPLICATE_REJECT_CODE",
      });
      return;
    }
    handleDbError(res, err, "POST /api/admin/reject-codes");
  }
});

router.patch("/admin/reject-codes/:code", async (req, res) => {
  try {
    const pool = resolvePool();
    if (!(await requireSiteModerator(req, res, pool, deps.authDeps))) return;

    const codeParam = String(req.params.code ?? "").trim().toUpperCase();
    const parsed = rejectCodeInputSchema.safeParse({ ...req.body, code: codeParam });
    if (!parsed.success) {
      res.status(400).json({
        error: "Check the reject code fields and ensure any authority URL uses https://.",
        code: "INVALID_REJECT_CODE",
        details: parsed.error.flatten(),
      });
      return;
    }

    const d = parsed.data;
    if (
      containsPersonalDetails(
        `${d.code} ${d.title} ${d.summary} ${d.taxslayerPath} ${d.fixSteps.join(" ")} ${d.authorityCitation}`,
      )
    ) {
      res.status(400).json({
        error: "Remove any taxpayer ID, email, or phone number before saving.",
        code: "PII_BLOCKED",
      });
      return;
    }

    const result = await pool.query(
      `UPDATE efile_reject_codes
       SET title = $2,
           category = $3,
           severity = $4,
           summary = $5,
           fix_steps = $6,
           taxslayer_path = $7,
           authority_citation = $8,
           authority_url = $9,
           related_forms = $10,
           tax_year = $11,
           verified_on = $12,
           is_active = $13,
           updated_at = now()
       WHERE code = $1
       RETURNING code, title, category, severity, summary, fix_steps, taxslayer_path,
                 authority_citation, authority_url, related_forms, tax_year, verified_on,
                 is_active, updated_at`,
      [
        d.code,
        d.title,
        d.category,
        d.severity,
        d.summary,
        d.fixSteps,
        d.taxslayerPath,
        d.authorityCitation,
        d.authorityUrl,
        d.relatedForms,
        d.taxYear,
        d.verifiedOn,
        d.isActive,
      ],
    );

    if (result.rowCount === 0) {
      res.status(404).json({
        error: "Reject code not found.",
        code: "REJECT_CODE_NOT_FOUND",
      });
      return;
    }

    invalidateBootstrapCache(pool);
    res.json(mapAdminRejectCodeRow(result.rows[0]));
  } catch (err) {
    handleDbError(res, err, "PATCH /api/admin/reject-codes/:code");
  }
});

router.post("/admin/reject-codes/:code/deactivate", async (req, res) => {
  try {
    const pool = resolvePool();
    if (!(await requireSiteModerator(req, res, pool, deps.authDeps))) return;

    const codeParam = String(req.params.code ?? "").trim().toUpperCase();
    const result = await pool.query(
      `UPDATE efile_reject_codes
       SET is_active = false, updated_at = now()
       WHERE code = $1
       RETURNING code, title, category, severity, summary, fix_steps, taxslayer_path,
                 authority_citation, authority_url, related_forms, tax_year, verified_on,
                 is_active, updated_at`,
      [codeParam],
    );

    if (result.rowCount === 0) {
      res.status(404).json({
        error: "Reject code not found.",
        code: "REJECT_CODE_NOT_FOUND",
      });
      return;
    }

    invalidateBootstrapCache(pool);
    res.json(mapAdminRejectCodeRow(result.rows[0]));
  } catch (err) {
    handleDbError(res, err, "POST /api/admin/reject-codes/:code/deactivate");
  }
});

router.post("/admin/sync/groupsio", async (req, res) => {
  try {
    const pool = resolvePool();
    if (!(await requireSiteModerator(req, res, pool, deps.authDeps))) return;

    const maxPagesRaw = Number(req.body?.maxPages ?? 15);
    const maxPages = Number.isFinite(maxPagesRaw) && maxPagesRaw > 0 ? Math.min(maxPagesRaw, 50) : 15;
    const summary = await syncGroupsIoTopicSignals(pool, {
      apiKey: process.env.GROUPS_IO_API_KEY ?? "",
      groupName: process.env.GROUPS_IO_GROUP_NAME,
      maxPages,
      suggestionThreshold: Number(process.env.GUIDE_SUGGESTION_THRESHOLD ?? 10) || 10,
      dryRun: false,
    });
    invalidateBootstrapCache(pool);
    res.json({ ok: true, summary });
  } catch (err) {
    handleDbError(res, err, "POST /api/admin/sync/groupsio");
  }
});

  return router;
}

export default createSiteContentRouter();
