import { Router, type IRouter, type Request, type Response } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getNeonPool, NeonNotConfiguredError } from "@workspace/db/neon";
import { logger } from "../lib/logger";
import {
  isModeratorRole,
  resolvePartnerAccess,
  type PartnerAuthDeps,
} from "../lib/partner-auth";
import { containsPersonalDetails } from "../lib/privacy";
import { publicWriteRateLimit } from "../middlewares/rate-limit";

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
    error: "The live calendar service could not complete this request. Try again shortly.",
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

function isValidIrsSourceUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return (
      parsed.protocol === "https:" &&
      (parsed.hostname === "irs.gov" || parsed.hostname.endsWith(".irs.gov")) &&
      !parsed.username &&
      !parsed.password &&
      !parsed.port
    );
  } catch {
    return false;
  }
}

function isValidIsoDate(raw: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const parsed = new Date(`${raw}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === raw;
}

const calendarMilestoneCategories = [
  "filing_window",
  "information_returns",
  "refund_rule",
  "deadline",
  "support",
  "review",
] as const;

const calendarMilestoneSchema = z.object({
  taxYear: z.number().int().min(1900).max(2200),
  title: z.string().trim().min(1).max(200),
  milestoneDate: z
    .string()
    .trim()
    .refine(isValidIsoDate, { message: "Enter a valid calendar date." })
    .nullable(),
  dateDisplay: z.string().trim().max(120),
  category: z.enum(calendarMilestoneCategories),
  description: z.string().trim().max(2000),
  sourceLabel: z.string().trim().min(1).max(160),
  sourceUrl: z
    .string()
    .trim()
    .max(1000)
    .refine(isValidIrsSourceUrl, {
      message: "Source URL must use HTTPS and an official irs.gov domain.",
    }),
  verifiedOn: z
    .string()
    .trim()
    .refine(isValidIsoDate, { message: "Enter a valid verification date." }),
  sortOrder: z.number().int().min(0).max(10000),
  isActive: z.boolean(),
});

function mapCalendarMilestoneRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    taxYear: Number(row.tax_year),
    title: String(row.title ?? ""),
    milestoneDate: toIsoDate(row.milestone_date),
    dateDisplay: String(row.date_display ?? ""),
    category: String(row.category ?? ""),
    description: String(row.description ?? ""),
    sourceLabel: String(row.source_label ?? ""),
    sourceUrl: String(row.source_url ?? ""),
    verifiedOn: toIsoDate(row.verified_on),
    sortOrder: Number(row.sort_order),
    isActive: Boolean(row.is_active),
  };
}

const CALENDAR_MILESTONE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/;

async function requireCalendarModerator(
  req: Request,
  res: Response,
  pool: ReturnType<typeof getNeonPool>,
  authDeps?: PartnerAuthDeps,
): Promise<boolean> {
  const access = await resolvePartnerAccess(req, pool, authDeps);
  if (!access.authenticated || !access.userId) {
    res.status(401).json({
      error: "Sign in with a moderator account to manage IRS calendar milestones.",
      code: "UNAUTHORIZED",
    });
    return false;
  }
  if (!access.verifiedMember || !isModeratorRole(access.role)) {
    res.status(403).json({
      error: "Moderator access is required to manage IRS calendar milestones.",
      code: "MODERATOR_REQUIRED",
    });
    return false;
  }
  return true;
}

async function hasPartnerEventRoleSchema(pool: ReturnType<typeof getNeonPool>) {
  const result = await pool.query(
    `SELECT to_regclass('public.partner_event_roles') AS partner_event_roles_table`,
  );
  return Boolean(result.rows[0]?.partner_event_roles_table);
}

function intendedRolesProjection(eventAlias: string, roleSchemaReady: boolean) {
  if (!roleSchemaReady) return "ARRAY[]::text[] AS intended_roles";
  return `COALESCE(
    ARRAY(
      SELECT role.title
      FROM partner_event_roles AS event_role
      JOIN training_roles AS role ON role.id = event_role.role_id
      WHERE event_role.event_id = ${eventAlias}.id
      ORDER BY role.sort_order, role.title
    ),
    ARRAY[]::text[]
  ) AS intended_roles`;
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
    intendedRoles: Array.isArray(row.intended_roles)
      ? row.intended_roles.map(String)
      : [],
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
    intendedRoleIds: z
      .array(
        z.enum([
          "preparer",
          "quality-reviewer",
          "site-coordinator",
          "greeter-screener-client-facilitator",
          "instructor",
          "interpreter-translator",
          "technology-coordinator",
          "volunteer-coordinator-recruiter",
          "marketing-volunteer",
          "tax-coach-self-preparation",
        ]),
      )
      .max(10)
      .default([]),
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
    if (new Set(data.intendedRoleIds).size !== data.intendedRoleIds.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["intendedRoleIds"],
        message: "Choose each intended volunteer role only once.",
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
      const roleSchemaReady = await hasPartnerEventRoleSchema(pool);
      const [seasonsRes, milestonesRes, eventsRes, locatorRes] = await Promise.all([
        pool.query(
          `SELECT tax_year, filing_season_year, is_active, season_opens_on, filing_deadline_on, annual_review_on, notes
           FROM tax_seasons
           ORDER BY tax_year DESC`,
        ),
        pool.query(
          `SELECT id, tax_year, title, milestone_date, date_display, category,
                  description, source_label, source_url, verified_on, sort_order
           FROM irs_calendar_milestones
           WHERE is_active = true
           ORDER BY tax_year DESC, sort_order ASC, milestone_date ASC NULLS LAST`,
        ),
        pool.query(
          `SELECT event.id, event.title, event.organization_name, event.organization_domain,
                  event.description, event.starts_at, event.ends_at, event.time_zone,
                  event.event_format, event.location, event.event_url, event.status,
                  event.created_at, event.reviewed_at,
                  ${intendedRolesProjection("event", roleSchemaReady)}
           FROM partner_events AS event
           WHERE event.status = 'approved'
           ORDER BY event.starts_at ASC, event.created_at ASC`,
        ),
        pool.query(
          `SELECT url
           FROM site_links
           WHERE id = 'irs-vita-tce-site-locator' AND is_active = true
           LIMIT 1`,
        ),
      ]);

      const milestonesByYear = new Map<
        number,
        Array<{
          id: string;
          taxYear: number;
          title: string;
          milestoneDate: string;
          dateDisplay: string;
          category: string;
          description: string;
          sourceLabel: string;
          sourceUrl: string;
          verifiedOn: string;
        }>
      >();
      for (const row of milestonesRes.rows) {
        const year = Number(row.tax_year);
        const list = milestonesByYear.get(year) ?? [];
        list.push({
          id: String(row.id),
          taxYear: year,
          title: String(row.title ?? ""),
          milestoneDate: toIsoDate(row.milestone_date),
          dateDisplay: String(row.date_display ?? ""),
          category: String(row.category ?? ""),
          description: String(row.description ?? ""),
          sourceLabel: String(row.source_label ?? ""),
          sourceUrl: String(row.source_url ?? ""),
          verifiedOn: toIsoDate(row.verified_on),
        });
        milestonesByYear.set(year, list);
      }

      const taxSeasons = seasonsRes.rows.map((row) => {
        const taxYear = Number(row.tax_year);
        return {
          taxYear,
          filingSeasonYear: Number(row.filing_season_year),
          isActive: Boolean(row.is_active),
          seasonOpensOn: toIsoDate(row.season_opens_on),
          filingDeadlineOn: toIsoDate(row.filing_deadline_on),
          annualReviewOn: toIsoDate(row.annual_review_on),
          notes: String(row.notes ?? ""),
          milestones: milestonesByYear.get(taxYear) ?? [],
        };
      });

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

  router.get("/admin/irs-calendar-milestones", async (req, res): Promise<void> => {
    try {
      const pool = resolvePool();
      if (!(await requireCalendarModerator(req, res, pool, deps.authDeps))) return;
      const [yearsRes, milestonesRes] = await Promise.all([
        pool.query(`SELECT tax_year FROM tax_seasons ORDER BY tax_year DESC`),
        pool.query(
          `SELECT id, tax_year, title, milestone_date, date_display, category,
                  description, source_label, source_url, verified_on, sort_order, is_active
           FROM irs_calendar_milestones
           ORDER BY tax_year DESC, sort_order ASC, milestone_date ASC NULLS LAST, title ASC`,
        ),
      ]);
      res.json({
        taxYears: yearsRes.rows.map((row) => Number(row.tax_year)),
        milestones: milestonesRes.rows.map((row) => mapCalendarMilestoneRow(row)),
      });
    } catch (err) {
      handleDbError(res, err, "GET /api/admin/irs-calendar-milestones");
    }
  });

  router.post("/admin/irs-calendar-milestones", async (req, res): Promise<void> => {
    try {
      const pool = resolvePool();
      if (!(await requireCalendarModerator(req, res, pool, deps.authDeps))) return;

      const parsed = calendarMilestoneSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: "Please check the IRS milestone details and source.",
          code: "INVALID_CALENDAR_MILESTONE",
          details: parsed.error.flatten(),
        });
        return;
      }

      const data = parsed.data;
      const seasonRes = await pool.query(
        `SELECT tax_year FROM tax_seasons WHERE tax_year = $1 LIMIT 1`,
        [data.taxYear],
      );
      if (seasonRes.rowCount === 0) {
        res.status(400).json({
          error: "Choose a tax year that exists in the calendar.",
          code: "INVALID_CALENDAR_TAX_YEAR",
        });
        return;
      }

      const insertRes = await pool.query(
        `INSERT INTO irs_calendar_milestones (
           id, tax_year, title, milestone_date, date_display, category, description,
           source_label, source_url, verified_on, sort_order, is_active
         )
         VALUES ($1, $2, $3, $4::date, $5, $6, $7, $8, $9, $10::date, $11, $12)
         RETURNING id, tax_year, title, milestone_date, date_display, category, description,
                   source_label, source_url, verified_on, sort_order, is_active`,
        [
          randomUUID(),
          data.taxYear,
          data.title,
          data.milestoneDate,
          data.dateDisplay,
          data.category,
          data.description,
          data.sourceLabel,
          data.sourceUrl,
          data.verifiedOn,
          data.sortOrder,
          data.isActive,
        ],
      );
      res.status(201).json(mapCalendarMilestoneRow(insertRes.rows[0]));
    } catch (err) {
      handleDbError(res, err, "POST /api/admin/irs-calendar-milestones");
    }
  });

  router.patch("/admin/irs-calendar-milestones/:id", async (req, res): Promise<void> => {
    try {
      const pool = resolvePool();
      if (!(await requireCalendarModerator(req, res, pool, deps.authDeps))) return;
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      if (!id || !CALENDAR_MILESTONE_ID_PATTERN.test(id)) {
        res.status(400).json({
          error: "Invalid IRS milestone identifier.",
          code: "INVALID_CALENDAR_MILESTONE_ID",
        });
        return;
      }

      const parsed = calendarMilestoneSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: "Please check the IRS milestone details and source.",
          code: "INVALID_CALENDAR_MILESTONE",
          details: parsed.error.flatten(),
        });
        return;
      }

      const data = parsed.data;
      const seasonRes = await pool.query(
        `SELECT tax_year FROM tax_seasons WHERE tax_year = $1 LIMIT 1`,
        [data.taxYear],
      );
      if (seasonRes.rowCount === 0) {
        res.status(400).json({
          error: "Choose a tax year that exists in the calendar.",
          code: "INVALID_CALENDAR_TAX_YEAR",
        });
        return;
      }

      const updateRes = await pool.query(
        `UPDATE irs_calendar_milestones
         SET tax_year = $2, title = $3, milestone_date = $4::date, date_display = $5,
             category = $6, description = $7, source_label = $8, source_url = $9,
             verified_on = $10::date, sort_order = $11, is_active = $12, updated_at = now()
         WHERE id = $1
         RETURNING id, tax_year, title, milestone_date, date_display, category, description,
                   source_label, source_url, verified_on, sort_order, is_active`,
        [
          id,
          data.taxYear,
          data.title,
          data.milestoneDate,
          data.dateDisplay,
          data.category,
          data.description,
          data.sourceLabel,
          data.sourceUrl,
          data.verifiedOn,
          data.sortOrder,
          data.isActive,
        ],
      );
      if (updateRes.rowCount === 0) {
        res.status(404).json({
          error: "IRS calendar milestone not found.",
          code: "CALENDAR_MILESTONE_NOT_FOUND",
        });
        return;
      }
      res.json(mapCalendarMilestoneRow(updateRes.rows[0]));
    } catch (err) {
      handleDbError(res, err, "PATCH /api/admin/irs-calendar-milestones/:id");
    }
  });

  router.post("/admin/irs-calendar-milestones/:id/deactivate", async (req, res): Promise<void> => {
    try {
      const pool = resolvePool();
      if (!(await requireCalendarModerator(req, res, pool, deps.authDeps))) return;
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      if (!id || !CALENDAR_MILESTONE_ID_PATTERN.test(id)) {
        res.status(400).json({
          error: "Invalid IRS milestone identifier.",
          code: "INVALID_CALENDAR_MILESTONE_ID",
        });
        return;
      }

      const updateRes = await pool.query(
        `UPDATE irs_calendar_milestones
         SET is_active = false, updated_at = now()
         WHERE id = $1
         RETURNING id, tax_year, title, milestone_date, date_display, category, description,
                   source_label, source_url, verified_on, sort_order, is_active`,
        [id],
      );
      if (updateRes.rowCount === 0) {
        res.status(404).json({
          error: "IRS calendar milestone not found.",
          code: "CALENDAR_MILESTONE_NOT_FOUND",
        });
        return;
      }
      res.json(mapCalendarMilestoneRow(updateRes.rows[0]));
    } catch (err) {
      handleDbError(res, err, "POST /api/admin/irs-calendar-milestones/:id/deactivate");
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

      const roleSchemaReady = await hasPartnerEventRoleSchema(pool);
      const result = await pool.query(
        `SELECT event.id, event.title, event.organization_name, event.organization_domain,
                event.description, event.starts_at, event.ends_at, event.time_zone,
                event.event_format, event.location, event.event_url, event.status,
                event.review_reason, event.created_at, event.reviewed_at,
                ${intendedRolesProjection("event", roleSchemaReady)}
         FROM partner_events AS event
         WHERE event.submitter_user_id = $1
         ORDER BY event.created_at DESC`,
        [access.userId],
      );

      res.json(result.rows.map((row) => mapPartnerEventRow(row, { includeReviewReason: true })));
    } catch (err) {
      handleDbError(res, err, "GET /api/partner-events/mine");
    }
  });

  router.post("/partner-events", publicWriteRateLimit, async (req, res) => {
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
      const roleSchemaReady = await hasPartnerEventRoleSchema(pool);
      if (!roleSchemaReady && data.intendedRoleIds.length > 0) {
        res.status(503).json({
          error: "Volunteer role labels are not available until the learning-content update is applied.",
          code: "ROLE_LABELS_NOT_READY",
        });
        return;
      }
      if (data.intendedRoleIds.length > 0) {
        const rolesRes = await pool.query(
          `SELECT id
           FROM training_roles
           WHERE id = ANY($1::text[]) AND is_active = true`,
          [data.intendedRoleIds],
        );
        if (rolesRes.rowCount !== data.intendedRoleIds.length) {
          res.status(400).json({
            error: "Choose roles from the current volunteer role list.",
            code: "INVALID_PARTNER_EVENT_ROLES",
          });
          return;
        }
      }
      const combinedText = `${data.title} ${data.organizationName} ${data.description} ${data.location} ${data.eventUrl}`;
      if (containsPersonalDetails(combinedText)) {
        res.status(400).json({
          error:
            "A common taxpayer-ID, email, or phone pattern was flagged. Remove all taxpayer and client details; this filter does not reliably identify names, addresses, or every sensitive detail.",
          code: "PII_BLOCKED",
        });
        return;
      }

      const insertValues = [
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
      ];
      const insertRes = await pool.query(
        roleSchemaReady
          ? `WITH inserted AS (
           INSERT INTO partner_events (
             title, organization_name, organization_domain, description,
             starts_at, ends_at, time_zone, event_format, location, event_url,
             status, submitter_user_id
           )
           VALUES ($1, $2, $3, $4, $5::timestamptz, $6::timestamptz, $7, $8, $9, $10, 'pending', $11)
           RETURNING *
         ),
         inserted_roles AS (
           INSERT INTO partner_event_roles (event_id, role_id)
           SELECT inserted.id, selected.role_id
           FROM inserted
           CROSS JOIN unnest($12::text[]) AS selected(role_id)
           RETURNING event_id, role_id
         )
         SELECT inserted.*,
                COALESCE(
                  ARRAY(
                    SELECT role.title
                    FROM inserted_roles AS event_role
                    JOIN training_roles AS role ON role.id = event_role.role_id
                    WHERE event_role.event_id = inserted.id
                    ORDER BY role.sort_order, role.title
                  ),
                  ARRAY[]::text[]
                ) AS intended_roles
         FROM inserted`
          : `INSERT INTO partner_events (
               title, organization_name, organization_domain, description,
               starts_at, ends_at, time_zone, event_format, location, event_url,
               status, submitter_user_id
             )
             VALUES ($1, $2, $3, $4, $5::timestamptz, $6::timestamptz, $7, $8, $9, $10, 'pending', $11)
             RETURNING *, ARRAY[]::text[] AS intended_roles`,
        roleSchemaReady ? [...insertValues, data.intendedRoleIds] : insertValues,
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

      const roleSchemaReady = await hasPartnerEventRoleSchema(pool);
      const result = await pool.query(
        `SELECT event.id, event.title, event.organization_name, event.organization_domain,
                event.description, event.starts_at, event.ends_at, event.time_zone,
                event.event_format, event.location, event.event_url, event.status,
                event.review_reason, event.created_at, event.reviewed_at,
                ${intendedRolesProjection("event", roleSchemaReady)}
         FROM partner_events AS event
         ORDER BY
           CASE event.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END ASC,
           event.created_at ASC`,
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
            "A common taxpayer-ID, email, or phone pattern was flagged. Remove all taxpayer and client details; this filter does not reliably identify names, addresses, or every sensitive detail.",
          code: "PII_BLOCKED",
        });
        return;
      }

      const nextStatus = decision === "approve" ? "approved" : "rejected";
      const roleSchemaReady = await hasPartnerEventRoleSchema(pool);
      const updateRes = await pool.query(
        roleSchemaReady
          ? `WITH updated AS (
           UPDATE partner_events
           SET status = $2,
               reviewed_by_user_id = $3,
               reviewed_at = now(),
               review_reason = $4,
               updated_at = now()
           WHERE id = $1 AND status = 'pending'
           RETURNING *
         )
         SELECT event.*,
                COALESCE(
                  ARRAY(
                    SELECT role.title
                    FROM partner_event_roles AS event_role
                    JOIN training_roles AS role ON role.id = event_role.role_id
                    WHERE event_role.event_id = event.id
                    ORDER BY role.sort_order, role.title
                  ),
                  ARRAY[]::text[]
                ) AS intended_roles
         FROM updated AS event`
          : `UPDATE partner_events
             SET status = $2,
                 reviewed_by_user_id = $3,
                 reviewed_at = now(),
                 review_reason = $4,
                 updated_at = now()
             WHERE id = $1 AND status = 'pending'
             RETURNING *, ARRAY[]::text[] AS intended_roles`,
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
