import { getNeonPool } from "@workspace/db/neon";
import {
  buildParameterLookup,
  HOT_TOPICS_SQL,
  mapCorrectionRow,
  mapGuideRow,
  mapHotTopicRow,
  mapParameterRow,
  mapPublicationRow,
  mapRejectCodeRow,
  resolveDeep,
  toGuideSummary,
} from "./mappers";
import {
  BOOTSTRAP_CACHE_TTL_MS,
  bootstrapCacheByPool,
  isUndefinedTableError,
  toIsoDate,
  toIsoTimestamp,
  type SitePayloads,
} from "./shared";

export async function loadSitePayloads(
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

export async function getSitePayloads(pool: ReturnType<typeof getNeonPool>): Promise<SitePayloads> {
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
