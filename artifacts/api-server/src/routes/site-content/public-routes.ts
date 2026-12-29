import { randomUUID } from "node:crypto";
import type { IRouter, Response } from "express";
import { z } from "zod";
import type { getNeonPool } from "@workspace/db/neon";
import {
  containsPersonalDetails,
  PERSONAL_DETAILS_BLOCKED_MESSAGE,
} from "../../lib/privacy";
import { publicWriteRateLimit } from "../../middlewares/rate-limit";
import {
  HOT_TOPICS_SQL,
  mapHotTopicRow,
  mapParameterRow,
  mapRejectCodeRow,
} from "./mappers";
import { getSitePayloads } from "./payloads";
import {
  handleDbError,
  invalidateBootstrapCache,
  toIsoDate,
  type SitePayloadKey,
} from "./shared";

export function registerSiteContentPublicRoutes(
  router: IRouter,
  resolvePool: () => ReturnType<typeof getNeonPool>,
): void {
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
      error: PERSONAL_DETAILS_BLOCKED_MESSAGE,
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
}
