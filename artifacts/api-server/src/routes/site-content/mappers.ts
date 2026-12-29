import { z } from "zod";
import { resolveGuideTemplateTokens } from "../../lib/text-utils";
import { toIsoDate, toIsoTimestamp } from "./shared";

export function mapGuideRow(row: Record<string, unknown>) {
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

export function toGuideSummary(guide: ReturnType<typeof mapGuideRow>) {
  return {
    slug: guide.slug,
    title: guide.title,
    topicArea: guide.topicArea,
    taxYear: guide.taxYear,
    status: guide.status,
    summary: guide.summary,
    shortAnswer: guide.shortAnswer,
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

export function mapCorrectionRow(row: Record<string, unknown>) {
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

export function mapPublicationRow(row: Record<string, unknown>) {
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

export function mapParameterRow(row: Record<string, unknown>) {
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

export function mapRejectCodeRow(row: Record<string, unknown>) {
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

export function mapAdminRejectCodeRow(row: Record<string, unknown>) {
  return {
    ...mapRejectCodeRow(row),
    isActive: Boolean(row.is_active ?? true),
    updatedAt: toIsoTimestamp(row.updated_at),
  };
}

export const rejectCodeInputSchema = z.object({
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

export const HOT_TOPICS_SQL = `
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

export function mapHotTopicRow(row: Record<string, unknown>) {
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

export type ParameterLookup = Map<string, string>;

export function buildParameterLookup(
  params: ReturnType<typeof mapParameterRow>[],
): ParameterLookup {
  const map: ParameterLookup = new Map();
  for (const param of params) {
    map.set(`${param.parameterKey}@${param.taxYear}`, param.valueText);
  }
  return map;
}

const resolveString = resolveGuideTemplateTokens;

export function resolveDeep<T>(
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

export const homeTaskOrderSchema = z.object({
  taskIds: z
    .array(z.string().trim().min(1, "Task ID cannot be empty.").max(120))
    .min(1, "Provide at least one homepage task.")
    .max(100),
});

export function mapHomeTaskRow(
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
