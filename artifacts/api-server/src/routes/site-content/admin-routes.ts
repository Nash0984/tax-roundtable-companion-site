import type { IRouter } from "express";
import type { getNeonPool } from "@workspace/db/neon";
import { checkOffSource, listSourceChecks } from "../../lib/source-check-list";
import { syncGroupsIoTopicSignals } from "../../lib/groupsio-topic-miner";
import {
  isModeratorRole,
  resolvePartnerAccess,
  type PartnerAuthDeps,
} from "../../lib/partner-auth";
import {
  containsPersonalDetails,
  PERSONAL_DETAILS_BLOCKED_MESSAGE,
} from "../../lib/privacy";
import {
  buildParameterLookup,
  homeTaskOrderSchema,
  mapAdminRejectCodeRow,
  mapCorrectionRow,
  mapGuideRow,
  mapHomeTaskRow,
  mapParameterRow,
  rejectCodeInputSchema,
} from "./mappers";
import {
  handleDbError,
  invalidateBootstrapCache,
  requireSiteModerator,
  toIsoTimestamp,
} from "./shared";

export function registerSiteContentAdminRoutes(
  router: IRouter,
  resolvePool: () => ReturnType<typeof getNeonPool>,
  authDeps?: PartnerAuthDeps,
): void {
router.get("/site/moderator", async (req, res) => {
  try {
    const pool = resolvePool();
    const access = await resolvePartnerAccess(req, pool, authDeps);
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

    const [guidesRes, correctionsRes, signalsRes, suggestionsRes, syncRes, homeTasksRes, seasonRes, sourceChecks] =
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
      listSourceChecks(pool),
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
      sourceChecks,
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

router.put("/admin/home-tasks/order", async (req, res) => {
  try {
    const pool = resolvePool();
    const access = await resolvePartnerAccess(req, pool, authDeps);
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
    if (!(await requireSiteModerator(req, res, pool, authDeps))) return;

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
    if (!(await requireSiteModerator(req, res, pool, authDeps))) return;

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
        error: PERSONAL_DETAILS_BLOCKED_MESSAGE,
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
    if (!(await requireSiteModerator(req, res, pool, authDeps))) return;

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
        error: PERSONAL_DETAILS_BLOCKED_MESSAGE,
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
    if (!(await requireSiteModerator(req, res, pool, authDeps))) return;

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

router.post("/admin/source-checks/check-off", async (req, res) => {
  try {
    const pool = resolvePool();
    const access = await resolvePartnerAccess(req, pool, authDeps);
    if (!access.authenticated || !access.userId) {
      res.status(401).json({ error: "Sign in with a moderator account to check off a source.", code: "UNAUTHORIZED" });
      return;
    }
    if (!access.verifiedMember || !isModeratorRole(access.role)) {
      res.status(403).json({ error: "Moderator access is required to check off a source.", code: "MODERATOR_REQUIRED" });
      return;
    }
    const url = typeof req.body?.url === "string" ? req.body.url : "";
    const changedAt = typeof req.body?.changedAt === "string" ? req.body.changedAt : "";
    if (Number.isNaN(Date.parse(changedAt))) {
      res.status(400).json({ error: "Reload the desk, then check off the source.", code: "INVALID_CHECK_OFF" });
      return;
    }
    if (!url || !(await checkOffSource(pool, url, access.userId, new Date(changedAt).toISOString()))) {
      res.status(404).json({ error: "That source is not on the list.", code: "SOURCE_NOT_FOUND" });
      return;
    }
    invalidateBootstrapCache(pool);
    res.status(204).end();
  } catch (err) {
    handleDbError(res, err, "POST /api/admin/source-checks/check-off");
  }
});

router.post("/admin/sync/groupsio", async (req, res) => {
  try {
    const pool = resolvePool();
    if (!(await requireSiteModerator(req, res, pool, authDeps))) return;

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
}
