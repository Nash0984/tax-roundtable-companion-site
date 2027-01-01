import { Router, type IRouter, type Request, type Response } from "express";
import { loadFigureFiller } from "../lib/figure-placeholders";
import { getNeonPool, isNeonConfigured } from "@workspace/db/neon";

export interface ErrataRouterDeps {
  getPool?: typeof getNeonPool;
  isConfigured?: typeof isNeonConfigured;
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function createErrataRouter(deps: ErrataRouterDeps = {}): IRouter {
  const router: IRouter = Router();
  const getPool = deps.getPool ?? getNeonPool;
  const isConfigured = deps.isConfigured ?? isNeonConfigured;

  router.get("/errata", async (req: Request, res: Response) => {
    if (!isConfigured()) {
      res.status(503).json({
        error: "Database is not configured.",
        code: "DATABASE_UNAVAILABLE",
      });
      return;
    }

    const taxYearParam = typeof req.query["taxYear"] === "string" ? Number(req.query["taxYear"]) : null;
    const statusParam = typeof req.query["status"] === "string" ? req.query["status"].trim() : "";

    try {
      const pool = getPool();
      const fillFigures = await loadFigureFiller(pool);
      const conditions = ["show_on_site = true"];
      const params: Array<string | number> = [];

      if (taxYearParam && Number.isInteger(taxYearParam)) {
        params.push(taxYearParam);
        conditions.push(`tax_year = $${params.length}`);
      }
      if (statusParam) {
        params.push(statusParam);
        conditions.push(`status = $${params.length}`);
      }

      const result = await pool.query(
        `SELECT id,
                publication_label AS "publication",
                tax_year AS "taxYear",
                page,
                also_affects AS "alsoAffects",
                what_is_wrong AS "whatIsWrong",
                what_to_do_instead AS "whatToDoInstead",
                related_guide_slug AS "relatedGuideSlug",
                status,
                verified_on AS "verifiedOn",
                primary_sources AS "primarySources",
                reported_by AS "reportedBy",
                updated_at AS "updatedAt"
         FROM pub_corrections
         WHERE ${conditions.join(" AND ")}
         ORDER BY tax_year DESC, verified_on DESC NULLS LAST, id ASC`,
        params,
      );

      res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
      res.json({
        count: result.rows.length,
        items: result.rows.map(fillFigures),
      });
    } catch (err) {
      req.log?.error({ err }, "GET /api/errata failed");
      res.status(503).json({
        error: "Failed to load publication corrections.",
        code: "DATABASE_ERROR",
      });
    }
  });

  router.get("/errata/feed.xml", async (req: Request, res: Response) => {
    if (!isConfigured()) {
      res.status(503).type("text/plain").send("Database unavailable");
      return;
    }

    try {
      const pool = getPool();
      const fillFigures = await loadFigureFiller(pool);
      const result = await pool.query(
        `SELECT id,
                publication_label AS "publication",
                tax_year AS "taxYear",
                page,
                what_is_wrong AS "whatIsWrong",
                what_to_do_instead AS "whatToDoInstead",
                status,
                verified_on AS "verifiedOn",
                updated_at AS "updatedAt"
         FROM pub_corrections
         WHERE show_on_site = true
         ORDER BY tax_year DESC, verified_on DESC NULLS LAST, id ASC
         LIMIT 50`,
      );

      const baseUrl = "https://free-tax-prep-navigator.cloud.run";
      const itemsXml = result.rows
        .map(fillFigures)
        .map((row: Record<string, unknown>) => {
          const title = `${String(row.publication ?? "")} (${String(row.taxYear ?? "")}) — ${String(row.page ?? "")} [${String(row.status ?? "")}]`;
          const description = `Issue: ${String(row.whatIsWrong ?? "")} Action: ${String(row.whatToDoInstead ?? "")}`;
          const pubDate = row.verifiedOn
            ? new Date(`${String(row.verifiedOn).slice(0, 10)}T12:00:00Z`).toUTCString()
            : new Date(String(row.updatedAt ?? Date.now())).toUTCString();
          const guid = `${baseUrl}/errata/#${encodeURIComponent(String(row.id ?? ""))}`;
          return [
            "    <item>",
            `      <title>${escapeXml(title)}</title>`,
            `      <link>${baseUrl}/errata/</link>`,
            `      <guid isPermaLink="false">${escapeXml(guid)}</guid>`,
            `      <pubDate>${escapeXml(pubDate)}</pubDate>`,
            `      <description>${escapeXml(description)}</description>`,
            "    </item>",
          ].join("\n");
        })
        .join("\n");

      const xml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<rss version="2.0">',
        "  <channel>",
        "    <title>Free Tax Prep Navigator — Publication &amp; Exam Errata</title>",
        `    <link>${baseUrl}/errata/</link>`,
        "    <description>Verified IRS publication corrections and Link &amp; Learn certification exam errata for VITA and TCE volunteers.</description>",
        "    <language>en-us</language>",
        itemsXml,
        "  </channel>",
        "</rss>",
      ].join("\n");

      res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
      res.type("application/rss+xml; charset=utf-8").send(xml);
    } catch (err) {
      req.log?.error({ err }, "GET /api/errata/feed.xml failed");
      res.status(503).type("text/plain").send("Failed to generate errata feed");
    }
  });

  return router;
}

export default createErrataRouter();
