import { Router, type IRouter, type Request, type Response } from "express";
import { getNeonPool, isNeonConfigured } from "@workspace/db/neon";
import { loadFigureFiller } from "../lib/figure-placeholders";
import { containsPersonalDetails } from "../lib/privacy";

export interface SearchRouterDeps {
  getPool?: typeof getNeonPool;
  isConfigured?: typeof isNeonConfigured;
}

export function createSearchRouter(deps: SearchRouterDeps = {}): IRouter {
  const router: IRouter = Router();
  const getPool = deps.getPool ?? getNeonPool;
  const isConfigured = deps.isConfigured ?? isNeonConfigured;

  router.get("/search", async (req: Request, res: Response) => {
    const rawQuery = typeof req.query["q"] === "string" ? req.query["q"].trim() : "";
    if (!rawQuery) {
      res.json({
        query: "",
        total: 0,
        guides: [],
        corrections: [],
        rejectCodes: [],
        parameters: [],
      });
      return;
    }

    if (rawQuery.length > 200) {
      res.status(400).json({
        error: "Search query must be 200 characters or fewer.",
        code: "QUERY_TOO_LONG",
      });
      return;
    }

    if (containsPersonalDetails(rawQuery)) {
      res.status(400).json({
        error:
          "Remove SSNs, ITINs, EINs, email addresses, or phone numbers before searching.",
        code: "PERSONAL_DETAILS_BLOCKED",
      });
      return;
    }

    if (!isConfigured()) {
      res.status(503).json({
        error: "Search database is not configured.",
        code: "DATABASE_UNAVAILABLE",
      });
      return;
    }

    try {
      const pool = getPool();
      const pattern = `%${rawQuery}%`;
      const [guidesRes, correctionsRes, rejectsRes, paramsRes, fillFigures] = await Promise.all([
        pool.query(
          `SELECT slug, title, topic_area AS "topicArea", tax_year AS "taxYear", summary
           FROM guides
           WHERE status = 'published'
             AND (
               title ILIKE $1
               OR summary ILIKE $1
               OR short_answer ILIKE $1
               OR array_to_string(keywords, ' ') ILIKE $1
             )
           ORDER BY tax_year DESC, title ASC
           LIMIT 12`,
          [pattern],
        ),
        pool.query(
          `SELECT id, publication_label AS "publicationLabel", tax_year AS "taxYear", page, what_is_wrong AS "whatIsWrong", what_to_do_instead AS "whatToDoInstead", related_guide_slug AS "relatedGuideSlug"
           FROM pub_corrections
           WHERE show_on_site = true
             AND (
               publication_label ILIKE $1
               OR what_is_wrong ILIKE $1
               OR what_to_do_instead ILIKE $1
             )
           ORDER BY tax_year DESC, id ASC
           LIMIT 8`,
          [pattern],
        ),
        pool.query(
          `SELECT code, title, category, severity, summary, taxslayer_path AS "taxslayerPath"
           FROM efile_reject_codes
           WHERE is_active = true
             AND (
               code ILIKE $1
               OR title ILIKE $1
               OR summary ILIKE $1
               OR array_to_string(related_forms, ' ') ILIKE $1
             )
           ORDER BY code ASC
           LIMIT 10`,
          [pattern],
        ),
        pool.query(
          `SELECT parameter_key AS "parameterKey", label, tax_year AS "taxYear", value_text AS "valueText", authority_citation AS "authorityCitation"
           FROM tax_parameters
           WHERE status = 'active'
             AND (
               parameter_key ILIKE $1
               OR label ILIKE $1
               OR value_text ILIKE $1
               OR authority_citation ILIKE $1
             )
           ORDER BY tax_year DESC, label ASC
           LIMIT 10`,
          [pattern],
        ),
        loadFigureFiller(pool),
      ]);

      const guides = guidesRes.rows.map(fillFigures);
      const corrections = correctionsRes.rows.map(fillFigures);
      const rejectCodes = rejectsRes.rows;
      const parameters = paramsRes.rows;

     res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=120");
      res.json({
        query: rawQuery,
        total: guides.length + corrections.length + rejectCodes.length + parameters.length,
        guides,
        corrections,
        rejectCodes,
        parameters,
      });
    } catch (err) {
      req.log?.error({ err }, "GET /api/search failed");
      res.status(503).json({
        error: "Search database query failed.",
        code: "DATABASE_ERROR",
      });
    }
  });

  return router;
}

export default createSearchRouter();
