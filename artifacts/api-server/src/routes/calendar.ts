import { Router, type IRouter, type Response } from "express";
import { z } from "zod";
import { getNeonPool, NeonNotConfiguredError } from "@workspace/db/neon";
import { logger } from "../lib/logger";
import {
  isModeratorRole,
  resolvePartnerAccess,
  type PartnerAuthDeps,
} from "../lib/partner-auth";
import { containsPersonalDetails } from "../lib/privacy";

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
    error: "Could not read from or write to the Neon database. Check server logs for details.",
    code: "DB_ERROR",
  });
}

function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz }).format();
    return true;
  } catch {
    return false;
  }
}

function isValidHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

function mapPartnerEventRow(
  row: Record<string, unknown>,
  options: { includeReviewReason?: boolean } = {},
) {
  const base = {
    id: String(row.id),
    title: String(row.title),
    organizationName: String(row.organization_name),
    organizationDomain: String(row.organization_domain),
    description: String(row.description),
    startsAt: toIsoTimestamp(row.starts_at) ?? "",
    endsAt: toIsoTimestamp(row.ends_at) ?? "",
    timeZone: String(row.time_zone),
    format: String(row.event_format) as "online" | "in_person" | "hybrid",
    location: row.location ? String(row.location) : null,
    eventUrl: String(row.event_url),
    status: String(row.status) as "pending" | "approved" | "rejected",
    createdAt: toIsoTimestamp(row.created_at) ?? "",
    reviewedAt: toIsoTimestamp(row.reviewed_at),
  };

  if (options.includeReviewReason) {
    return {
      ...base,
      reviewReason: row.review_reason ? String(row.review_reason) : "",
    };
  }
  return base;
}

const partnerEventSubmissionSchema = z
  .object({
    title: z.string().trim().min(5, "Title must be at least 5 characters.").max(160),
    organizationName: z
      .string()
      .trim()
      .min(2, "Organization name must be at least 2 characters.")
      .max(120),
    description: z
      .string()
      .trim()
      .min(20, "Description must be at least 20 characters.")
      .max(2500),
    startsAt: z.string().trim().refine((v) => !Number.isNaN(Date.parse(v)), {
      message: "Enter a valid start date and time.",
    }),
    endsAt: z.string().trim().refine((v) => !Number.isNaN(Date.parse(v)), {
      message: "Enter a valid end date and time.",
    }),
    timeZone: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .refine(isValidTimeZone, { message: "Enter a valid IANA time zone, such as America/Chicago." }),
    format: z.enum(["online", "in_person", "hybrid"]),
    location: z.string().trim().max(200).optional().default(""),
    eventUrl: z
      .string()
      .trim()
      .max(500)
      .refine(isValidHttpsUrl, { message: "Event link must be a valid https:// URL." }),
  })
  .superRefine((data, ctx) => {
    if (new Date(data.endsAt).getTime() <= new Date(data.startsAt).getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endsAt"],
        message: "The end time must be later than the start time.",
      });
    }
    if (data.format !== "online" && data.location.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["location"],
        message: "Location is required for in-person and hybrid events.",
      });
    }
  });

const reviewEventSchema = z
  .object({
    decision: z.enum(["approve", "reject"]),
    reason: z.string().trim().max(1000).optional().default(""),
  })
  .superRefine((data, ctx) => {
    if (data.decision === "reject" && data.reason.trim().length < 5) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["reason"],
        message: "Provide a brief reason (at least 5 characters) when rejecting an event.",
      });
    }
  });

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createCalendarRouter(
  deps: {
    getPool?: typeof getNeonPool;
    authDeps?: PartnerAuthDeps;
  } = {},
): IRouter {
  const router: IRouter = Router();
  const resolvePool = deps.getPool ?? getNeonPool;

  router.get("/calendar", async (_req, res) => {
    try {
      const pool = resolvePool();
      const [seasonsRes, eventsRes, locatorRes] = await Promise.all([
        pool.query(
          `SELECT tax_year, filing_season_year, is_active, season_opens_on, filing_deadline_on, annual_review_on, notes
           FROM tax_seasons
           ORDER BY tax_year DESC`,
        ),
        pool.query(
          `SELECT id, title, organization_name, organization_domain, description,
                  starts_at, ends_at, time_zone, event_format, location, event_url,
                  status, created_at, reviewed_at
           FROM partner_events
           WHERE status = 'approved'
           ORDER BY starts_at ASC, created_at ASC`,
        ),
        pool.query(
          `SELECT url
           FROM site_links
           WHERE id = 'irs-vita-tce-site-locator' AND is_active = true
           LIMIT 1`,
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

      const locatorUrl = locatorRes.rows[0]?.url ? String(locatorRes.rows[0].url) : null;

      res.json({
        taxSeasons,
        partnerEvents: eventsRes.rows.map((row) => mapPartnerEventRow(row)),
        locatorUrl,
      });
    } catch (err) {
      handleDbError(res, err, "GET /api/calendar");
    }
  });

  router.get("/partner-events/access", async (req, res) => {
    try {
      const pool = resolvePool();
      const access = await resolvePartnerAccess(req, pool, deps.authDeps);
      res.json({
        verifiedMember: access.verifiedMember,
        role: access.role,
        organizationDomain: access.organizationDomain,
        message: access.message,
      });
    } catch (err) {
      handleDbError(res, err, "GET /api/partner-events/access");
    }
  });

  router.get("/partner-events/mine", async (req, res) => {
    try {
      const pool = resolvePool();
      const access = await resolvePartnerAccess(req, pool, deps.authDeps);
      if (!access.authenticated || !access.userId) {
        res.status(401).json({
          error: "Sign in to view your submitted partner events.",
          code: "UNAUTHORIZED",
        });
        return;
      }
      if (!access.verifiedMember) {
        res.status(403).json({
          error: access.message,
          code: "PARTNER_MEMBERSHIP_REQUIRED",
        });
        return;
      }

      const result = await pool.query(
        `SELECT id, title, organization_name, organization_domain, description,
                starts_at, ends_at, time_zone, event_format, location, event_url,
                status, review_reason, created_at, reviewed_at
         FROM partner_events
         WHERE submitter_user_id = $1
         ORDER BY created_at DESC`,
        [access.userId],
      );

      res.json(result.rows.map((row) => mapPartnerEventRow(row, { includeReviewReason: true })));
    } catch (err) {
      handleDbError(res, err, "GET /api/partner-events/mine");
    }
  });

  router.post("/partner-events", async (req, res) => {
    try {
      const pool = resolvePool();
      const access = await resolvePartnerAccess(req, pool, deps.authDeps);
      if (!access.authenticated || !access.userId) {
        res.status(401).json({
          error: "Sign in with your partner account before submitting an event.",
          code: "UNAUTHORIZED",
        });
        return;
      }
      if (!access.verifiedMember || !access.organizationDomain) {
        res.status(403).json({
          error: access.message,
          code: "PARTNER_MEMBERSHIP_REQUIRED",
        });
        return;
      }

      const parsed = partnerEventSubmissionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: "Please check the event details and try again.",
          code: "INVALID_PARTNER_EVENT",
          details: parsed.error.flatten(),
        });
        return;
      }

      const data = parsed.data;
      const combinedText = `${data.title} ${data.organizationName} ${data.description} ${data.location} ${data.eventUrl}`;
      if (containsPersonalDetails(combinedText)) {
        res.status(400).json({
          error:
            "Remove any taxpayer ID (SSN, ITIN, EIN), email address, or phone number before submitting.",
          code: "PII_BLOCKED",
        });
        return;
      }

      const insertRes = await pool.query(
        `INSERT INTO partner_events (
           title, organization_name, organization_domain, description,
           starts_at, ends_at, time_zone, event_format, location, event_url,
           status, submitter_user_id
         ) VALUES ($1, $2, $3, $4, $5::timestamptz, $6::timestamptz, $7, $8, $9, $10, 'pending', $11)
         RETURNING id, title, organization_name, organization_domain, description,
                   starts_at, ends_at, time_zone, event_format, location, event_url,
                   status, review_reason, created_at, reviewed_at`,
        [
          data.title,
          data.organizationName,
          access.organizationDomain,
          data.description,
          data.startsAt,
          data.endsAt,
          data.timeZone,
          data.format,
          data.format === "online" ? "" : data.location,
          data.eventUrl,
          access.userId,
        ],
      );

      res.status(201).json(
        mapPartnerEventRow(insertRes.rows[0], { includeReviewReason: true }),
      );
    } catch (err) {
      handleDbError(res, err, "POST /api/partner-events");
    }
  });

  router.get("/admin/partner-events", async (req, res) => {
    try {
      const pool = resolvePool();
      const access = await resolvePartnerAccess(req, pool, deps.authDeps);
      if (!access.authenticated || !access.userId) {
        res.status(401).json({
          error: "Sign in with a moderator account to review partner event submissions.",
          code: "UNAUTHORIZED",
        });
        return;
      }
      if (!access.verifiedMember || !isModeratorRole(access.role)) {
        res.status(403).json({
          error: "Moderator access is required to review partner event submissions.",
          code: "MODERATOR_REQUIRED",
        });
        return;
      }

      const result = await pool.query(
        `SELECT id, title, organization_name, organization_domain, description,
                starts_at, ends_at, time_zone, event_format, location, event_url,
                status, review_reason, created_at, reviewed_at
         FROM partner_events
         ORDER BY
           CASE status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END ASC,
           created_at ASC`,
      );

      res.json(result.rows.map((row) => mapPartnerEventRow(row, { includeReviewReason: true })));
    } catch (err) {
      handleDbError(res, err, "GET /api/admin/partner-events");
    }
  });

  router.post("/admin/partner-events/:id/review", async (req, res) => {
    try {
      const pool = resolvePool();
      const access = await resolvePartnerAccess(req, pool, deps.authDeps);
      if (!access.authenticated || !access.userId) {
        res.status(401).json({
          error: "Sign in with a moderator account to review partner event submissions.",
          code: "UNAUTHORIZED",
        });
        return;
      }
      if (!access.verifiedMember || !isModeratorRole(access.role)) {
        res.status(403).json({
          error: "Moderator access is required to review partner event submissions.",
          code: "MODERATOR_REQUIRED",
        });
        return;
      }

      const eventId = String(req.params.id ?? "").trim();
      if (!UUID_PATTERN.test(eventId)) {
        res.status(400).json({
          error: "Invalid event identifier.",
          code: "INVALID_EVENT_ID",
        });
        return;
      }

      const parsed = reviewEventSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: "Please check your review decision and reason.",
          code: "INVALID_REVIEW",
          details: parsed.error.flatten(),
        });
        return;
      }

      const { decision, reason } = parsed.data;
      if (reason && containsPersonalDetails(reason)) {
        res.status(400).json({
          error:
            "Remove any taxpayer ID (SSN, ITIN, EIN), email address, or phone number from the review note.",
          code: "PII_BLOCKED",
        });
        return;
      }

      const nextStatus = decision === "approve" ? "approved" : "rejected";
      const updateRes = await pool.query(
        `UPDATE partner_events
         SET status = $2,
             reviewed_by_user_id = $3,
             reviewed_at = now(),
             review_reason = $4,
             updated_at = now()
         WHERE id = $1 AND status = 'pending'
         RETURNING id, title, organization_name, organization_domain, description,
                   starts_at, ends_at, time_zone, event_format, location, event_url,
                   status, review_reason, created_at, reviewed_at`,
        [eventId, nextStatus, access.userId, decision === "reject" ? reason : ""],
      );

      if (updateRes.rowCount === 0) {
        const existsRes = await pool.query(`SELECT status FROM partner_events WHERE id = $1`, [
          eventId,
        ]);
        if (existsRes.rowCount === 0) {
          res.status(404).json({
            error: "Partner event submission not found.",
            code: "EVENT_NOT_FOUND",
          });
          return;
        }
        res.status(409).json({
          error: `This event was already ${String(existsRes.rows[0].status)}.`,
          code: "EVENT_ALREADY_REVIEWED",
        });
        return;
      }

      res.json(mapPartnerEventRow(updateRes.rows[0], { includeReviewReason: true }));
    } catch (err) {
      handleDbError(res, err, "POST /api/admin/partner-events/:id/review");
    }
  });

  return router;
}

export default createCalendarRouter();
