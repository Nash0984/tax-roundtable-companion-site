import { Router, type IRouter } from "express";
import { z } from "zod";
import { getNeonPool } from "@workspace/db/neon";
import type { PartnerAuthDeps } from "../../lib/partner-auth";
import { invalidateSiteTitleCache } from "../../lib/site-title-cache";
import {
  handleDbError,
  invalidateBootstrapCache,
  requireSiteModerator,
} from "./shared";

const SITE_SETTING_KEYS = [
  "site_title",
  "site_tagline",
  "peer_bar_text",
  "footer_disclaimer",
  "groups_io_url",
  "groups_io_label",
  "jawn_branding_enabled",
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
    jawn_branding_enabled: z.enum(["true", "false"]).optional().default("false"),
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
    jawn_branding_enabled: values.get("jawn_branding_enabled") === "true" ? "true" : "false",
  };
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
