import assert from "node:assert/strict";
import http, { type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, afterEach, before, beforeEach, describe, it, mock } from "node:test";
import express from "express";
import { closeNeonPool, getNeonPool } from "@workspace/db/neon";
import {
  AskAssistantResponse,
  GetAssistantStatusResponse,
} from "@workspace/api-zod";
import app from "../app";
import { apiNotFoundHandler, errorHandler } from "../middlewares/error-handler";
import { assistantPersonNameDetector } from "../lib/presidio-person-name-detector";
import { createSiteContentRouter } from "./site-content";

async function startServer(
  handler: express.Express,
): Promise<{ server: Server; baseUrl: string }> {
  const server = http.createServer(handler);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address() as AddressInfo;
  return { server, baseUrl: `http://127.0.0.1:${address.port}` };
}

async function stopServer(server: Server | undefined): Promise<void> {
  if (!server) return;
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
}

const TEST_NEON_URL = "postgresql://test:test@127.0.0.1:5432/tax_roundtable_test";

const LLM_ENV_KEYS = [
  "LLM_PROVIDER",
  "LLM_MODEL",
  "LLM_BASE_URL",
  "LLM_ALLOWED_HOSTS",
  "ANTHROPIC_API_KEY",
  "OPENAI_API_KEY",
  "GEMINI_API_KEY",
  "OPENAI_COMPATIBLE_API_KEY",
  "RULES_API_BASE_URL",
  "RULES_API_ALLOWED_HOSTS",
] as const;

type QueryResult = { rows: Record<string, unknown>[]; rowCount?: number };
type QueryStub = (sql: string, values?: unknown[]) => Promise<QueryResult> | QueryResult;

function stubNeonQueries(handler: QueryStub) {
  process.env.NEON_DATABASE_URL = TEST_NEON_URL;
  const pool = getNeonPool();
  const recorded: { sql: string; values?: unknown[] }[] = [];

  mock.method(pool, "query", async (sql: unknown, values?: unknown[]) => {
    const queryText = typeof sql === "string" ? sql : String(sql);
    recorded.push({ sql: queryText, values });
    const result = await handler(queryText, values);
    return {
      rows: result.rows,
      rowCount: result.rowCount ?? result.rows.length,
    };
  });

  return recorded;
}

describe("API server endpoints", () => {
  let server: Server;
  let baseUrl: string;
  const savedEnv = new Map<string, string | undefined>();

  before(async () => {
    savedEnv.set("DATABASE_URL", process.env.DATABASE_URL);
    savedEnv.set("NEON_DATABASE_URL", process.env.NEON_DATABASE_URL);
    for (const key of LLM_ENV_KEYS) {
      savedEnv.set(key, process.env[key]);
      delete process.env[key];
    }
    await closeNeonPool();
    delete process.env.DATABASE_URL;
    delete process.env.NEON_DATABASE_URL;

    await new Promise<void>((resolve, reject) => {
      server = app.listen(0, "127.0.0.1", (err?: Error) => {
        if (err) {
          reject(err);
          return;
        }
        resolve();
      });
    });

    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterEach(async () => {
    mock.restoreAll();
    await closeNeonPool();
    delete process.env.DATABASE_URL;
    delete process.env.NEON_DATABASE_URL;
    for (const key of LLM_ENV_KEYS) {
      delete process.env[key];
    }
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => {
        if (err) {
          reject(err);
          return;
        }
        resolve();
      });
    });
    await closeNeonPool();

    for (const [key, value] of savedEnv.entries()) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  });

  describe("middleware, headers, and error handling", () => {
    it("sets security headers and removes x-powered-by", async () => {
      const res = await fetch(`${baseUrl}/api/does-not-exist`);
      assert.equal(res.status, 404);
      assert.equal(res.headers.get("x-powered-by"), null);
      assert.equal(res.headers.get("x-content-type-options"), "nosniff");
      assert.equal(res.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
      assert.equal(res.headers.get("x-frame-options"), "SAMEORIGIN");
    });

    it("returns 404 for unknown API routes", async () => {
      const res = await fetch(`${baseUrl}/api/does-not-exist`);
      assert.equal(res.status, 404);
    });

    it("returns 400 for malformed JSON request bodies", async () => {
      const res = await fetch(`${baseUrl}/api/errata/reports`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{bad json",
      });
      assert.equal(res.status, 400);
    });

    it("returns 413 for JSON payloads exceeding the 64kb body limit", async () => {
      const oversized = JSON.stringify({ question: "a".repeat(70_000) });
      const res = await fetch(`${baseUrl}/api/assistant/ask`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: oversized,
      });
      assert.equal(res.status, 413);
    });
  });

  describe("GET /api/healthz", () => {
    it("returns 503 when the required database is not configured", async () => {
      const res = await fetch(`${baseUrl}/api/healthz`);
      assert.equal(res.status, 503);
      assert.deepEqual(await res.json(), { status: "degraded", database: "unconfigured" });
    });

    it("reports connected when the database ping succeeds", async () => {
      const recorded = stubNeonQueries(async () => ({ rows: [{ "?column?": 1 }] }));

      const res = await fetch(`${baseUrl}/api/healthz`);
      assert.equal(res.status, 200);
      assert.ok(res.headers.get("x-request-id"), "sets X-Request-Id correlation header");
      const body = (await res.json()) as {
        status: string;
        database: string;
        dbLatencyMs: number;
        uptimeSeconds: number;
      };
      assert.equal(body.status, "ok");
      assert.equal(body.database, "connected");
      assert.equal(typeof body.dbLatencyMs, "number");
      assert.equal(typeof body.uptimeSeconds, "number");
      assert.equal(recorded[0]?.sql, "SELECT 1");

      const aliasRes = await fetch(`${baseUrl}/health`);
      assert.equal(aliasRes.status, 200);
    });

    it("returns 503 degraded when the database ping fails", async () => {
      stubNeonQueries(async () => {
        throw new Error("connection refused");
      });

      const res = await fetch(`${baseUrl}/api/healthz`);
      assert.equal(res.status, 503);
      assert.deepEqual(await res.json(), { status: "degraded", database: "error" });
    });
  });

  describe("GET /livez and /api/livez", () => {
    it("returns 200 ok even when the database is not configured", async () => {
      const rootRes = await fetch(`${baseUrl}/livez`);
      assert.equal(rootRes.status, 200);
      assert.deepEqual(await rootRes.json(), { status: "ok" });

      const apiRes = await fetch(`${baseUrl}/api/livez`);
      assert.equal(apiRes.status, 200);
      assert.deepEqual(await apiRes.json(), { status: "ok" });
    });
  });

  describe("GET /api/site/bootstrap", () => {
    it("returns 503 DB_NOT_CONFIGURED when database is unconfigured", async () => {
      const res = await fetch(`${baseUrl}/api/site/bootstrap`);
      assert.equal(res.status, 503);
      const body = (await res.json()) as { code: string; error: string };
      assert.equal(body.code, "DB_NOT_CONFIGURED");
    });

    it("returns 500 DB_ERROR when a database query throws", async () => {
      stubNeonQueries(async () => {
        throw new Error("unexpected query failure");
      });

      const res = await fetch(`${baseUrl}/api/site/bootstrap`);
      assert.equal(res.status, 500);
      const body = (await res.json()) as { code: string; error: string };
      assert.equal(body.code, "DB_ERROR");
    });

    it("returns resolved guides, corrections, prompts, and metadata", async () => {
      stubNeonQueries(async (sql) => {
        if (sql.includes("to_regclass('public.training_roles')")) {
          return { rows: [{ training_roles_table: "training_roles" }] };
        }
        if (sql.includes("AS content_as_of")) {
          return { rows: [{ content_as_of: "2026-02-05" }] };
        }
        if (sql.includes("FROM tax_seasons")) {
          return {
            rows: [
              {
                tax_year: 2026,
                filing_season_year: 2027,
                is_active: true,
                season_opens_on: "2027-01-26",
                filing_deadline_on: "2027-04-15",
                annual_review_on: "2026-11-15",
                notes: "Current filing season",
              },
            ],
          };
        }
        if (sql.includes("FROM topic_areas")) {
          return {
            rows: [{ id: "dependents", name: "Dependents", description: "Dependent rules", sort_order: 1 }],
          };
        }
        if (sql.includes("FROM starter_sets")) {
          return { rows: [{ id: "new-preparer", label: "New preparer", sort_order: 1 }] };
        }
        if (sql.includes("FROM tax_parameters")) {
          return {
            rows: [
              {
                id: "qr-2026",
                parameter_key: "qr_gross_income_limit",
                label: "Qualifying relative gross income limit",
                jurisdiction: "federal",
                tax_year: 2026,
                effective_from: "2026-01-01",
                effective_to: null,
                value_type: "currency",
                value_numeric: 5300,
                value_text: "$5,300",
                unit: "USD",
                authority_citation: "Rev. Proc. 2025-32",
                authority_url: "https://www.irs.gov/pub/irs-drop/rp-25-32.pdf",
                status: "active",
                verified_on: "2026-02-01",
                notes: "",
              },
              {
                id: "qr-2025",
                parameter_key: "qr_gross_income_limit",
                label: "Qualifying relative gross income limit",
                jurisdiction: "federal",
                tax_year: 2025,
                effective_from: "2025-01-01",
                effective_to: "2025-12-31",
                value_type: "currency",
                value_numeric: 5200,
                value_text: "$5,200",
                unit: "USD",
                authority_citation: "Rev. Proc. 2024-40",
                authority_url: "https://www.irs.gov/pub/irs-drop/rp-24-40.pdf",
                status: "active",
                verified_on: "2025-01-15",
                notes: "",
              },
            ],
          };
        }
        if (sql.includes("FROM publications")) {
          return {
            rows: [
              {
                id: "pub-4012",
                pub_code: "Pub 4012",
                title: "VITA/TCE Volunteer Resource Guide",
                tax_year: 2026,
                revision_label: "Rev. 10-2026",
                published_on: "2026-10-01",
                tag: "Core",
                is_current: true,
                official_url: "https://www.irs.gov/pub/irs-pdf/p4012.pdf",
                note: "Primary reference",
              },
            ],
          };
        }
        if (sql.includes("FROM guides")) {
          return {
            rows: [
              {
                slug: "qualifying-relative",
                title: "Qualifying Relative ({{guide_tax_year}})",
                topic_area: "Dependents",
                tax_year: 2026,
                status: "published",
                summary: "Limit is {{param:qr_gross_income_limit}} (prior {{prior_tax_year}}: {{param:qr_gross_income_limit@prior}}).",
                short_answer: "Active year {{active_tax_year}} limit: {{param:qr_gross_income_limit@2026}}.",
                scope: "In scope",
                source_line: "Rev. Proc. 2025-32",
                at_your_site: "Check income first",
                options_heading: null,
                options: [],
                sections: [],
                sources: [],
                references_list: ["Pub 4012"],
                starter_sets: ["new-preparer"],
                keywords: ["dependent"],
                last_reviewed_on: "2026-02-01",
                next_review_on: "2026-11-15",
                review_trigger: "Annual inflation update",
                review_due: false,
                source_changed_urls: [],
                helpful_yes: 4,
                helpful_no: 1,
              },
            ],
          };
        }
        if (sql.includes("FROM pub_corrections")) {
          return {
            rows: [
              {
                id: "corr-1",
                publication_id: "pub-4012",
                publication_label: "Pub 4012",
                tax_year: 2026,
                page: "C-5",
                also_affects: "",
                what_is_wrong: "Shows {{param:qr_gross_income_limit@2025}} instead of {{param:qr_gross_income_limit}}.",
                what_to_do_instead: "Use {{param:qr_gross_income_limit}}.",
                related_guide_slug: "qualifying-relative",
                status: "Verified",
                show_on_site: true,
                verified_on: "2026-02-05",
                primary_sources: [],
                reported_by: "Coordinator",
                reported_on: "2026-02-04",
              },
            ],
          };
        }
        if (sql.includes("FROM site_links")) {
          return {
            rows: [
              {
                id: "irs-pub-5166-certification",
                kind: "training",
                title: "IRS Pub. 5166",
                url: "https://www.irs.gov/pub/irs-pdf/p5166.pdf",
                description: "IRS requirements.",
                source_type: "official_irs",
                source_label: "IRS",
                topic: "certification-and-site-quality",
                tax_year: 2026,
                is_core_training_reference: true,
              },
            ],
          };
        }
        if (sql.includes("FROM training_steps")) {
          return {
            rows: [
              {
                id: "ethics-intake",
                title: "Complete ethics training",
                description: "Complete annual training.",
                topic: "ethics-and-privacy",
                stage: "universal",
                stage_label: "Universal",
                is_universal: true,
                tax_year: null,
                resources: [
                  {
                    id: "irs-pub-4961-ethics",
                    title: "Pub. 4961",
                    url: "https://www.irs.gov/pub/irs-pdf/p4961.pdf",
                    description: "Annual VSC test.",
                    sourceType: "official_irs",
                    sourceLabel: "IRS",
                    topic: "ethics-and-privacy",
                    taxYear: null,
                  },
                ],
              },
            ],
          };
        }
        if (sql.trimStart().startsWith("SELECT role.id")) {
          return {
            rows: [
              {
                id: "preparer",
                title: "Tax return preparer",
                duties: "Prepare assigned returns.",
                certification_guidance: "Tax-law certification is required.",
                guide_label: "Browse tax guides",
                guide_href: "/guides/?topic=tax-law-and-forms",
                step_ids: ["ethics-intake"],
                resources: [
                  {
                    id: "irs-pub-5166-certification",
                    title: "IRS Pub. 5166",
                    url: "https://www.irs.gov/pub/irs-pdf/p5166.pdf",
                    description: "IRS requirements.",
                    sourceType: "official_irs",
                    sourceLabel: "IRS",
                    topic: "certification-and-site-quality",
                    taxYear: 2026,
                  },
                ],
              },
            ],
          };
        }
        if (sql.includes("FROM training_tracks")) {
          return {
            rows: [
              {
                id: "basic",
                kicker: "Core preparer",
                title: "Basic",
                description: "Basic certification track.",
                guide_label: "Browse tax guides",
                guide_href: "/guides/?topic=tax-law-and-forms",
              },
            ],
          };
        }
        if (sql.includes("FROM site_prompts")) {
          return {
            rows: [
              {
                id: "prompt-1",
                placement: "home",
                label: "Check {{active_tax_year}} limit ({{param:qr_gross_income_limit}})",
                href: "/guides/qualifying-relative/",
                icon_name: "book",
                sort_order: 1,
              },
            ],
          };
        }
        if (sql.includes("FROM site_settings")) {
          return {
            rows: [
              { setting_key: "site_title", value_text: "Free Tax Prep Roundtable" },
              { setting_key: "groups_io_url", value_text: "https://taxroundtable.groups.io/g/main" },
              { setting_key: "peer_bar_text", value_text: "Independent volunteer resource." },
              { setting_key: "footer_disclaimer", value_text: "Not an official IRS website." },
            ],
          };
        }
        if (sql.includes("FROM sync_state")) {
          return {
            rows: [
              {
                source_key: "errata_sheet",
                source_type: "sheet_sync",
                last_attempt_at: "2026-02-05T12:00:00.000Z",
                last_success_at: "2026-02-05T12:00:00.000Z",
                last_status: "ok",
              },
            ],
          };
        }
        return { rows: [] };
      });

      const res = await fetch(`${baseUrl}/api/site/bootstrap`);
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        source: string;
        activeTaxYear: number;
        contentAsOf: string;
        topics: { id: string; name: string; description: string; section: string }[];
        links: {
          id: string;
          sourceType: string;
          sourceLabel: string;
          isCoreTrainingReference: boolean;
        }[];
        guides: { title: string; summary: string; shortAnswer: string; helpful: { yes: number; no: number } }[];
        corrections: { whatIsWrong: string; whatToDoInstead: string }[];
        trainingRoleOptions: { id: string; title: string }[];
        prompts: { label: string }[];
        correctionsSync: { lastAttemptSucceeded: boolean };
        settings: Record<string, string>;
      };

      assert.equal(body.source, "cloud_sql");
      assert.equal(body.activeTaxYear, 2026);
      assert.equal(body.contentAsOf, "2026-02-05");
      assert.equal(body.guides[0]?.title, "Qualifying Relative (2026)");
      assert.equal(body.guides[0]?.summary, "Limit is $5,300 (prior 2025: $5,200).");
      assert.equal(body.guides[0]?.shortAnswer, "Active year 2026 limit: $5,300.");
      assert.deepEqual(body.guides[0]?.helpful, { yes: 4, no: 1 });
      assert.equal(body.corrections[0]?.whatIsWrong, "Shows $5,200 instead of $5,300.");
      assert.equal(body.corrections[0]?.whatToDoInstead, "Use $5,300.");
      assert.equal(body.prompts[0]?.label, "Check 2026 limit ($5,300)");
      assert.equal(body.links[0]?.sourceLabel, "IRS");
      assert.equal(body.links[0]?.isCoreTrainingReference, true);
      assert.deepEqual(body.trainingRoleOptions, [{ id: "preparer", title: "Tax return preparer" }]);
      for (const key of ["trainingSteps", "trainingRoles", "trainingTracks", "trainingReady"]) {
        assert.equal(key in body, false, `${key} belongs to /api/site/training`);
      }

      const trainingRes = await fetch(`${baseUrl}/api/site/training`);
      assert.equal(trainingRes.status, 200);
      const training = (await trainingRes.json()) as {
        trainingSteps: {
          id: string;
          title: string;
          topic: string;
          stage: string;
          stageLabel: string;
          isUniversal: boolean;
          taxYear: number | null;
          resources: {
            id: string;
            title: string;
            url: string;
            description: string;
            sourceType: string;
            sourceLabel: string;
            topic: string;
            taxYear: number | null;
          }[];
        }[];
        trainingReady: boolean;
        trainingRoles: {
          id: string;
          title: string;
          duties: string;
          certificationGuidance: string;
          guideLabel: string;
          guideHref: string;
          steps: { id: string }[];
          resources: { id: string; sourceType: string; sourceLabel: string }[];
        }[];
        trainingTracks: { id: string; title: string; guideHref: string }[];
      };
      assert.deepEqual(training.trainingSteps[0], {
        id: "ethics-intake",
        title: "Complete ethics training",
        description: "Complete annual training.",
        topic: "ethics-and-privacy",
        stage: "universal",
        stageLabel: "Universal",
        isUniversal: true,
        taxYear: null,
        resources: [
          {
            id: "irs-pub-4961-ethics",
            title: "Pub. 4961",
            url: "https://www.irs.gov/pub/irs-pdf/p4961.pdf",
            description: "Annual VSC test.",
            sourceType: "official_irs",
            sourceLabel: "IRS",
            topic: "ethics-and-privacy",
            taxYear: null,
          },
        ],
      });
      assert.equal(training.trainingReady, true);
      assert.deepEqual(training.trainingRoles[0], {
        id: "preparer",
        title: "Tax return preparer",
        duties: "Prepare assigned returns.",
        certificationGuidance: "Tax-law certification is required.",
        guideLabel: "Browse tax guides",
        guideHref: "/guides/?topic=tax-law-and-forms",
        steps: [training.trainingSteps[0]],
        resources: [
          {
            id: "irs-pub-5166-certification",
            title: "IRS Pub. 5166",
            url: "https://www.irs.gov/pub/irs-pdf/p5166.pdf",
            description: "IRS requirements.",
            sourceType: "official_irs",
            sourceLabel: "IRS",
            topic: "certification-and-site-quality",
            taxYear: 2026,
          },
        ],
      });
      assert.deepEqual(training.trainingTracks[0], {
        id: "basic",
        kicker: "Core preparer",
        title: "Basic",
        description: "Basic certification track.",
        guideLabel: "Browse tax guides",
        guideHref: "/guides/?topic=tax-law-and-forms",
      });
      assert.equal(body.correctionsSync.lastAttemptSucceeded, true);
      assert.equal(body.settings.site_title, "Free Tax Prep Roundtable");
      assert.equal(body.settings.groups_io_url, "https://taxroundtable.groups.io/g/main");
      assert.equal(body.settings.peer_bar_text, "Independent volunteer resource.");
      assert.equal(body.settings.footer_disclaimer, "Not an official IRS website.");

      const shellRes = await fetch(`${baseUrl}/api/site/shell`);
      assert.equal(shellRes.status, 200);
      const shell = (await shellRes.json()) as Record<string, unknown> & {
        guides: Record<string, unknown>[];
      };
      for (const omitted of ["parameters", "letters", "rejectCodes", "searchSynonyms", "hotTopics"]) {
        assert.equal(omitted in shell, false, `${omitted} should not be in /api/site/shell`);
      }
      assert.equal(shell.guides[0]?.slug, "qualifying-relative");
      assert.equal(shell.guides[0]?.title, "Qualifying Relative (2026)");
      assert.equal(shell.guides[0]?.summary, "Limit is $5,300 (prior 2025: $5,200).");
      assert.equal(typeof shell.guides[0]?.shortAnswer, "string");
      assert.equal(String(shell.guides[0]?.shortAnswer).trim().length > 0, true);
      for (const omittedGuideField of ["sections", "sources", "options", "scope", "sourceLine", "atYourSite", "reviewTrigger"]) {
        assert.equal(
          omittedGuideField in (shell.guides[0] ?? {}),
          false,
          `${omittedGuideField} should not be in shell guide summaries`,
        );
      }

      const figuresRes = await fetch(`${baseUrl}/api/site/figures`);
      assert.equal(figuresRes.status, 200);
      const figures = (await figuresRes.json()) as {
        parameters: unknown[];
        searchSynonyms: unknown[];
      };
      assert.equal(Array.isArray(figures.parameters), true);
      assert.ok(figures.parameters.length > 0);
      assert.equal(Array.isArray(figures.searchSynonyms), true);

      const lookupRes = await fetch(`${baseUrl}/api/site/letters-and-rejects`);
      assert.equal(lookupRes.status, 200);
      const lookup = (await lookupRes.json()) as {
        letters: unknown[];
        rejectCodes: unknown[];
      };
      assert.equal(Array.isArray(lookup.letters), true);
      assert.equal(Array.isArray(lookup.rejectCodes), true);

      const guideRes = await fetch(`${baseUrl}/api/guides/qualifying-relative`);
      assert.equal(guideRes.status, 200);
      const guideBody = (await guideRes.json()) as {
        guide: { slug: string; shortAnswer: string; sections: unknown[]; sources: unknown[] };
      };
      assert.equal(guideBody.guide.slug, "qualifying-relative");
      assert.equal(guideBody.guide.shortAnswer, "Active year 2026 limit: $5,300.");
      assert.equal(Array.isArray(guideBody.guide.sections), true);
      assert.equal(Array.isArray(guideBody.guide.sources), true);

      const missingGuideRes = await fetch(`${baseUrl}/api/guides/missing-guide`);
      assert.equal(missingGuideRes.status, 404);
      const missingGuideBody = (await missingGuideRes.json()) as { code: string };
      assert.equal(missingGuideBody.code, "GUIDE_NOT_FOUND");
    });

    it("does not map legacy site_settings alias keys onto authoritative keys", async () => {
      stubNeonQueries(async (sql) => {
        if (sql.includes("to_regclass('public.training_roles')")) {
          return { rows: [{ training_roles_table: null }] };
        }
        if (sql.includes("FROM site_settings")) {
          return {
            rows: [
              { setting_key: "site_name", value_text: "Legacy Title" },
              { setting_key: "community_discussion_url", value_text: "https://legacy.example.org" },
              { setting_key: "peer_bar_notice", value_text: "Legacy peer bar" },
              { setting_key: "footer_notice", value_text: "Legacy footer" },
            ],
          };
        }
        return { rows: [] };
      });

      const res = await fetch(`${baseUrl}/api/site/bootstrap`);
      assert.equal(res.status, 200);
      const body = (await res.json()) as { settings: Record<string, string> };

      assert.equal(body.settings.site_title, undefined);
      assert.equal(body.settings.groups_io_url, undefined);
      assert.equal(body.settings.peer_bar_text, undefined);
      assert.equal(body.settings.footer_disclaimer, undefined);
    });
  });

  describe("GET /api/handouts", () => {
    it("returns 503 when the database is unconfigured", async () => {
      const res = await fetch(`${baseUrl}/api/handouts`);
      assert.equal(res.status, 503);
    });

    it("maps active handouts", async () => {
      const sections = [{ heading: "Plan", kind: "fields", items: ["Amount I owe"] }];
      stubNeonQueries(async (sql) => {
        assert.match(sql, /FROM handouts\s+WHERE is_active = true/);
        return {
          rows: [
            {
              id: "you-owe-now-what",
              title: "You owe tax. Now what?",
              audience: "client",
              summary: "Balance due help.",
              volunteer_note: "Confirm fees.",
              intro: "File on time.",
              sections,
              sources: [{ label: "IRS Topic 202", url: "https://www.irs.gov/taxtopics/tc202" }],
              reviewed_on: "2026-12-25",
            },
          ],
        };
      });
      const res = await fetch(`${baseUrl}/api/handouts`);
      assert.equal(res.status, 200);
      const body = (await res.json()) as { handouts: Record<string, unknown>[] };
      assert.equal(body.handouts.length, 1);
      assert.equal(body.handouts[0]?.volunteerNote, "Confirm fees.");
      assert.equal(body.handouts[0]?.reviewedOn, "2026-12-25");
      assert.deepEqual(body.handouts[0]?.sections, sections);
    });
  });

  describe("GET /api/site/training", () => {
    it("returns 503 DB_NOT_CONFIGURED when database is unconfigured", async () => {
      const res = await fetch(`${baseUrl}/api/site/training`);
      assert.equal(res.status, 503);
      const body = (await res.json()) as { code: string };
      assert.equal(body.code, "DB_NOT_CONFIGURED");
    });
  });

  describe("GET /api/site/moderator", () => {
  async function startModeratorApp(query: (sql: string) => Promise<{ rows: unknown[] }>) {
    const subApp = express();
    subApp.use(express.json());
    subApp.use(
      "/api",
      createSiteContentRouter({
        getPool: () => ({ query }) as never,
        authDeps: {
          getUserId: () => "user_mod",
          getVerifiedEmails: async () => ["mod@partner.org"],
          lookupModeratorRole: async () => "moderator",
          lookupGroupsIoRole: async () => null,
          hasGroupsIoConfig: () => false,
        },
      }),
    );
    return startServer(subApp);
  }

    it("returns 503 DB_NOT_CONFIGURED when database is unconfigured", async () => {
      const res = await fetch(`${baseUrl}/api/site/moderator`);
      assert.equal(res.status, 503);
      const body = (await res.json()) as { code: string };
      assert.equal(body.code, "DB_NOT_CONFIGURED");
    });

    it("returns 401 when unauthenticated and 403 when signed in as a non-moderator member", async () => {
      const runWithAuth = async (
        authDeps: NonNullable<Parameters<typeof createSiteContentRouter>[0]>["authDeps"],
      ) => {
        let queriedModeratorTables = false;
        const subApp = express();
        subApp.use(express.json());
        subApp.use(
          "/api",
          createSiteContentRouter({
            getPool: () =>
              ({
                query: async (sql: string) => {
                  if (sql.includes("FROM guides") || sql.includes("FROM pub_corrections")) {
                    queriedModeratorTables = true;
                  }
                  return { rows: [] };
                },
              }) as never,
            authDeps,
          }),
        );
        const { server, baseUrl: url } = await startServer(subApp);
        try {
          const res = await fetch(`${url}/api/site/moderator`);
          const body = (await res.json()) as { code: string };
          return { status: res.status, body, queriedModeratorTables };
        } finally {
          await stopServer(server);
        }
      };

      const anon = await runWithAuth({ getUserId: () => null });
      assert.equal(anon.status, 401);
      assert.equal(anon.body.code, "UNAUTHORIZED");
      assert.equal(anon.queriedModeratorTables, false);

      const member = await runWithAuth({
        getUserId: () => "user_member",
        getVerifiedEmails: async () => ["member@partner.org"],
        lookupModeratorRole: async () => null,
        lookupGroupsIoRole: async () => "member",
        hasGroupsIoConfig: () => true,
      });
      assert.equal(member.status, 403);
      assert.equal(member.body.code, "MODERATOR_REQUIRED");
      assert.equal(member.queriedModeratorTables, false);
    });

    it("orders guide suggestions by month, not by load time", async () => {
      const queries: string[] = [];
      const { server, baseUrl: url } = await startModeratorApp(async (sql: string) => {
        queries.push(sql);
        if (sql.includes("FROM tax_seasons")) return { rows: [{ tax_year: 2026 }] };
        return { rows: [] };
      });
      try {
        const res = await fetch(`${url}/api/site/moderator`);
        assert.equal(res.status, 200);
        const suggestionsSql = queries.find((sql) => /FROM guide_suggestions\s+ORDER BY/.test(sql));
        assert.ok(suggestionsSql, "expected the moderator desk to query guide_suggestions");
        assert.match(suggestionsSql, /ORDER BY month DESC, message_count DESC/);
      } finally {
        server.close();
      }
    });

    it("separates published guides, drafts, and guides needing review for verified moderators", async () => {
      const { server, baseUrl: url } = await startModeratorApp(async (sql: string) => {
        // Before the guides branch: the source list reads guides in a subquery.
        if (sql.includes("source_check")) return { rows: [] };
        if (sql.includes("FROM guides")) {
          return {
            rows: [
              {
                slug: "up-to-date",
                title: "Up to date",
                topic_area: "Filing",
                tax_year: 2026,
                status: "published",
                review_due: false,
                source_changed_urls: [],
              },
              {
                slug: "needs-review-date",
                title: "Needs review by date",
                topic_area: "Filing",
                tax_year: 2026,
                status: "published",
                review_due: true,
                source_changed_urls: [],
              },
              {
                slug: "needs-review-source",
                title: "Needs review by source change",
                topic_area: "Filing",
                tax_year: 2026,
                status: "published",
                review_due: false,
                source_changed_urls: ["https://www.irs.gov/pub/irs-pdf/p4012.pdf"],
              },
              {
                slug: "draft-guide",
                title: "Draft guide",
                topic_area: "Filing",
                tax_year: 2026,
                status: "draft",
                review_due: true,
                source_changed_urls: [],
              },
            ],
          };
        }
        if (sql.includes("FROM site_prompts")) {
          return {
            rows: [
              {
                id: "task-scope",
                label: "Check if we can prepare this return",
                href: "/guides/?topic=virtual-diy-and-scope&year=all",
                icon_name: "Check",
                sort_order: 1,
              },
              {
                id: "task-current-numbers",
                label: "Look up a {{active_tax_year}} number",
                href: "/guides/?topic=tax-law-and-forms",
                icon_name: "Search",
                sort_order: 2,
              },
            ],
          };
        }
        if (sql.includes("FROM tax_seasons")) {
          return { rows: [{ tax_year: 2026 }] };
        }
        return { rows: [] };
      });
      try {
        const res = await fetch(`${url}/api/site/moderator`);
        assert.equal(res.status, 200);
        const body = (await res.json()) as {
          publishedGuides: { slug: string }[];
          drafts: { slug: string }[];
          guidesNeedingReview: { slug: string }[];
          homeTasks: { id: string; label: string; sortOrder: number }[];
        };

        assert.equal(body.publishedGuides.length, 3);
        assert.deepEqual(
          body.drafts.map((g) => g.slug),
          ["draft-guide"],
        );
        assert.deepEqual(
          body.guidesNeedingReview.map((g) => g.slug),
          ["needs-review-date", "needs-review-source"],
        );
        assert.deepEqual(body.homeTasks, [
          {
            id: "task-scope",
            label: "Check if we can prepare this return",
            href: "/guides/?topic=virtual-diy-and-scope&year=all",
            iconName: "Check",
            sortOrder: 1,
          },
          {
            id: "task-current-numbers",
            label: "Look up a 2026 number",
            href: "/guides/?topic=tax-law-and-forms",
            iconName: "Search",
            sortOrder: 2,
          },
        ]);
      } finally {
        await stopServer(server);
      }
    });
  });

  describe("GET /api/parameters", () => {
    it("rejects out-of-range, non-numeric, and invalid query parameters with 400 without querying the database", async () => {
      const recorded = stubNeonQueries(async () => ({ rows: [] }));

      for (const query of [
        "?tax_year=1999",
        "?tax_year=2101",
        "?tax_year=0",
        "?tax_year=-2026",
        "?tax_year=2025.5",
        "?tax_year=not-a-year",
        "?tax_year=2026abc",
        "?tax_year=NaN",
        "?tax_year=Infinity",
        "?tax_year=",
        "?jurisdiction=",
        `?jurisdiction=${"a".repeat(33)}`,
        "?parameter_key=",
        `?parameter_key=${"k".repeat(121)}`,
      ]) {
        const res = await fetch(`${baseUrl}/api/parameters${query}`);
        assert.equal(res.status, 400, `Expected 400 for query ${query}`);
        const body = (await res.json()) as { error: string; code: string; details: unknown };
        assert.equal(body.error, "Invalid query parameters");
        assert.equal(body.code, "INVALID_QUERY_PARAMETERS");
        assert.ok(body.details);
      }

      assert.equal(recorded.length, 0);
    });

    it("returns 503 DB_NOT_CONFIGURED when database is unconfigured", async () => {
      const res = await fetch(`${baseUrl}/api/parameters?tax_year=2026`);
      assert.equal(res.status, 503);
      const body = (await res.json()) as { code: string };
      assert.equal(body.code, "DB_NOT_CONFIGURED");
    });

    it("applies parameterized filters and maps returned tax parameters", async () => {
      const recorded = stubNeonQueries(async () => ({
        rows: [
          {
            id: "param-1",
            parameter_key: "standard_deduction_single",
            label: "Standard deduction (Single)",
            jurisdiction: "federal",
            tax_year: 2026,
            effective_from: "2026-01-01",
            effective_to: null,
            value_type: "currency",
            value_numeric: 16100,
            value_text: "$16,100",
            unit: "USD",
            authority_citation: "Rev. Proc. 2025-32",
            authority_url: "https://www.irs.gov/pub/irs-drop/rp-25-32.pdf",
            status: "active",
            verified_on: "2026-02-01",
            notes: "",
          },
        ],
      }));

      const res = await fetch(
        `${baseUrl}/api/parameters?tax_year=2026&jurisdiction=federal&parameter_key=standard_deduction_single`,
      );
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        parameters: { parameterKey: string; taxYear: number; valueNumeric: number }[];
      };
      assert.equal(body.parameters.length, 1);
      assert.equal(body.parameters[0]?.parameterKey, "standard_deduction_single");
      assert.equal(body.parameters[0]?.taxYear, 2026);
      assert.equal(body.parameters[0]?.valueNumeric, 16100);
      assert.deepEqual(recorded[0]?.values, [2026, "federal", "standard_deduction_single"]);
    });
  });

  describe("POST /api/guides/:slug/helpful", () => {
    it("rejects invalid slugs and non-boolean helpful payloads with 400 without querying the database", async () => {
      const recorded = stubNeonQueries(async () => ({ rows: [], rowCount: 0 }));

      for (const slug of ["%20%20%20", "a".repeat(161)]) {
        const slugRes = await fetch(`${baseUrl}/api/guides/${slug}/helpful`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ helpful: true }),
        });
        assert.equal(slugRes.status, 400, `Expected 400 for slug ${slug}`);
        const body = (await slugRes.json()) as { error: string; code: string };
        assert.equal(body.error, "Invalid guide slug.");
        assert.equal(body.code, "INVALID_GUIDE_SLUG");
      }

      for (const payload of [
        {},
        { helpful: "yes" },
        { helpful: "true" },
        { helpful: "false" },
        { helpful: 1 },
        { helpful: 0 },
        { helpful: null },
        { helpful: [] },
        { helpful: {} },
      ]) {
        const res = await fetch(`${baseUrl}/api/guides/qualifying-relative/helpful`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        });
        assert.equal(res.status, 400, `Expected 400 for payload ${JSON.stringify(payload)}`);
        const body = (await res.json()) as { error: string; code: string };
        assert.equal(body.error, "Request body must include { helpful: boolean }.");
        assert.equal(body.code, "INVALID_REQUEST_BODY");
      }

      assert.equal(recorded.length, 0);
    });

    it("returns 404 when no published guide matches the slug", async () => {
      stubNeonQueries(async () => ({ rows: [], rowCount: 0 }));

      const res = await fetch(`${baseUrl}/api/guides/missing-guide/helpful`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ helpful: true }),
      });
      assert.equal(res.status, 404);
      const body = (await res.json()) as { error: string; code: string };
      assert.equal(body.code, "GUIDE_NOT_FOUND");
      assert.match(body.error, /not found/i);
    });

    it("increments helpful_yes and helpful_no and returns updated counts", async () => {
      const recorded = stubNeonQueries(async (sql) => ({
        rows: [
          {
            slug: "qualifying-relative",
            helpful_yes: sql.includes("SET helpful_yes =") ? 5 : 4,
            helpful_no: sql.includes("SET helpful_no =") ? 2 : 1,
          },
        ],
        rowCount: 1,
      }));

      const yesRes = await fetch(`${baseUrl}/api/guides/qualifying-relative/helpful`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ helpful: true }),
      });
      assert.equal(yesRes.status, 200);
      assert.deepEqual(await yesRes.json(), {
        slug: "qualifying-relative",
        helpful: { yes: 5, no: 1 },
      });
      assert.match(recorded[0]?.sql ?? "", /SET helpful_yes = helpful_yes \+ 1/);

      const noRes = await fetch(`${baseUrl}/api/guides/qualifying-relative/helpful`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ helpful: false }),
      });
      assert.equal(noRes.status, 200);
      assert.deepEqual(await noRes.json(), {
        slug: "qualifying-relative",
        helpful: { yes: 4, no: 2 },
      });
      assert.match(recorded[1]?.sql ?? "", /SET helpful_no = helpful_no \+ 1/);
    });
  });

  describe("POST /api/errata/reports", () => {
    it("rejects invalid fields and non-HTTPS primary source URLs with 400 without querying the database", async () => {
      const recorded = stubNeonQueries(async () => ({ rows: [], rowCount: 0 }));

      const invalidPayloads = [
        { publication: "P", whatIsWrong: "Too short publication name" },
        { publication: "P".repeat(121), whatIsWrong: "Publication name exceeds max length" },
        { publication: "Pub 4012", page: "1".repeat(41), whatIsWrong: "Page value exceeds max length" },
        { publication: "Pub 4012", whatIsWrong: "bad" },
        { publication: "Pub 4012", whatIsWrong: "x".repeat(1501) },
        {
          publication: "Pub 4012",
          whatIsWrong: "Wrong figure on page C-5",
          primarySourceUrl: "http://www.irs.gov/pub/irs-pdf/p4012.pdf",
        },
        {
          publication: "Pub 4012",
          whatIsWrong: "Wrong figure on page C-5",
          primarySourceUrl: "ftp://ftp.irs.gov/pub/p4012.pdf",
        },
        {
          publication: "Pub 4012",
          whatIsWrong: "Wrong figure on page C-5",
          primarySourceUrl: "javascript:alert(1)",
        },
        {
          publication: "Pub 4012",
          whatIsWrong: "Wrong figure on page C-5",
          primarySourceUrl: "data:text/html,test",
        },
        {
          publication: "Pub 4012",
          whatIsWrong: "Wrong figure on page C-5",
          primarySourceUrl: "file:///etc/passwd",
        },
        {
          publication: "Pub 4012",
          whatIsWrong: "Wrong figure on page C-5",
          primarySourceUrl: "not-a-valid-url",
        },
      ];

      for (const payload of invalidPayloads) {
        const res = await fetch(`${baseUrl}/api/errata/reports`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        });
        assert.equal(res.status, 400, `Expected 400 for payload ${JSON.stringify(payload)}`);
        const body = (await res.json()) as { error: string; code: string; details: unknown };
        assert.match(body.error, /https:\/\//);
        assert.equal(body.code, "INVALID_ERRATA_REPORT");
        assert.ok(body.details);
      }

      assert.equal(recorded.length, 0);
    });

    it("blocks SSNs, ITINs, EINs, emails, and phone numbers in any field with 400 PII_BLOCKED", async () => {
      const recorded = stubNeonQueries(async () => ({ rows: [], rowCount: 0 }));

      const piiPayloads = [
        { publication: "Pub 4012", whatIsWrong: "Taxpayer SSN 123-45-6789 hit an error on C-5" },
        { publication: "Pub 4012", whatIsWrong: "Spaced SSN 123 45 6789 appeared in example" },
        { publication: "Pub 4012", whatIsWrong: "Taxpayer ITIN 900-70-1234 rejected on Form 1040" },
        { publication: "Pub 4012", whatIsWrong: "Spaced ITIN 900 70 1234 on worksheet" },
        { publication: "Pub 4012", whatIsWrong: "Employer EIN 12-3456789 has wrong line reference" },
        { publication: "Pub 4012", whatIsWrong: "Contact jane.doe@example.com for details" },
        { publication: "Pub 4012", whatIsWrong: "Call 555-123-4567 about page C-5" },
        { publication: "Pub 4012", whatIsWrong: "Call (555) 123-4567 about page C-5" },
        { publication: "Pub 4012", whatIsWrong: "Call 555.123.4567 about page C-5" },
        { publication: "Pub 4012", whatIsWrong: "Call +1-555-123-4567 about page C-5" },
        { publication: "Pub 4012 (900-70-1234)", whatIsWrong: "Wrong figure on page C-5" },
        { publication: "Pub 4012", page: "123-45-6789", whatIsWrong: "Wrong figure on page C-5" },
        {
          publication: "Pub 4012",
          whatIsWrong: "Wrong figure on page C-5",
          primarySourceUrl: "https://www.irs.gov/pub/irs-pdf/p4012.pdf?contact=jane.doe@example.com",
        },
      ];

      for (const payload of piiPayloads) {
        const res = await fetch(`${baseUrl}/api/errata/reports`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        });
        assert.equal(res.status, 400, `Expected 400 PII_BLOCKED for payload ${JSON.stringify(payload)}`);
        const body = (await res.json()) as { code: string; error: string };
        assert.equal(body.code, "PII_BLOCKED");
        assert.match(body.error, /Automatic checks may miss some details/);
      }

      assert.equal(recorded.length, 0);
    });

    it("returns 503 DB_NOT_CONFIGURED when database is unconfigured", async () => {
      const res = await fetch(`${baseUrl}/api/errata/reports`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          publication: "Pub 4012",
          page: "C-5",
          whatIsWrong: "Qualifying relative gross income limit lists prior year amount.",
          primarySourceUrl: "https://www.irs.gov/pub/irs-drop/rp-25-32.pdf",
        }),
      });
      assert.equal(res.status, 503);
      const body = (await res.json()) as { code: string };
      assert.equal(body.code, "DB_NOT_CONFIGURED");
    });

    it("saves valid errata reports to the moderator queue with 201", async () => {
      const recorded = stubNeonQueries(async (sql) => {
        if (sql.includes("FROM tax_seasons")) {
          return { rows: [{ tax_year: 2026 }] };
        }
        return { rows: [], rowCount: 1 };
      });

      const res = await fetch(`${baseUrl}/api/errata/reports`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          publication: "Pub 4012",
          page: "C-5",
          whatIsWrong: "Qualifying relative gross income limit lists prior year amount.",
          primarySourceUrl: "https://www.irs.gov/pub/irs-drop/rp-25-32.pdf",
        }),
      });

      assert.equal(res.status, 201);
      const body = (await res.json()) as { id: string; status: string; message: string };
      assert.match(body.id, /^report-[0-9a-f-]{12}$/);
      assert.equal(body.status, "Reported");
      assert.match(body.message, /moderator queue/i);

      const insertCall = recorded.find((entry) => entry.sql.includes("INSERT INTO pub_corrections"));
      assert.ok(insertCall);
      assert.equal(insertCall.values?.[1], "Pub 4012");
      assert.equal(insertCall.values?.[2], 2026);
      assert.equal(insertCall.values?.[3], "C-5");
    });
  });

  describe("GET /api/assistant/status", () => {
    it("returns 503 DB_NOT_CONFIGURED when database is unconfigured", async () => {
      const res = await fetch(`${baseUrl}/api/assistant/status`);
      assert.equal(res.status, 503);
      const body = (await res.json()) as { code: string };
      assert.equal(body.code, "DB_NOT_CONFIGURED");
    });

    it("returns 503 DB_ERROR when database query fails", async () => {
      stubNeonQueries(async () => {
        throw new Error("timeout");
      });

      const res = await fetch(`${baseUrl}/api/assistant/status`);
      assert.equal(res.status, 503);
      const body = (await res.json()) as { code: string };
      assert.equal(body.code, "DB_ERROR");
    });

    it("returns schema-valid corpus and provider status", async () => {
      stubNeonQueries(async (sql) => {
        if (sql.includes("FROM tax_seasons")) return { rows: [{ tax_year: 2026 }] };
        if (sql.includes("FROM guides")) return { rows: [{ cnt: 12 }] };
        if (sql.includes("FROM pub_corrections")) return { rows: [{ cnt: 3 }] };
        if (sql.includes("FROM tax_parameters")) return { rows: [{ cnt: 45 }] };
        return { rows: [] };
      });

      const res = await fetch(`${baseUrl}/api/assistant/status`);
      assert.equal(res.status, 200);
      const parsed = GetAssistantStatusResponse.parse(await res.json());
      assert.equal(parsed.providerConfigured, false);
      assert.equal(parsed.provider, null);
      assert.equal(parsed.activeTaxYear, 2026);
      assert.equal(parsed.publishedGuidesCount, 12);
      assert.equal(parsed.verifiedCorrectionsCount, 3);
      assert.equal(parsed.taxParametersCount, 45);
      assert.equal(parsed.rulesApiConnected, false);
    });
  });

  describe("POST /api/assistant/ask", () => {
    let personNameDecision: boolean | Error;
    let screenedInputs: string[][];

    beforeEach(() => {
      personNameDecision = false;
      screenedInputs = [];
      mock.method(assistantPersonNameDetector, "detect", async (texts: string[]) => {
        screenedInputs.push(texts);
        if (personNameDecision instanceof Error) throw personNameDecision;
        return personNameDecision;
      });
    });

    it("rejects empty, whitespace-only, overlong, or invalid-year questions with 400", async () => {
      const invalidBodies = [
        {},
        { question: "" },
        { question: "   \n\t  " },
        { question: "q".repeat(1501) },
        { question: "What is the standard deduction?", taxYear: 1999 },
        { question: "What is the standard deduction?", taxYear: 2040 },
      ];

      for (const payload of invalidBodies) {
        const res = await fetch(`${baseUrl}/api/assistant/ask`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        });
        assert.equal(res.status, 400);
        const body = (await res.json()) as { code: string };
        assert.equal(body.code, "INVALID_QUESTION");
      }
    });

    it("rejects questions containing personal details with 422 PRIVACY_BLOCKED", async () => {
      for (const question of [
        "Can taxpayer 123-45-6789 claim EITC?",
        "Could taxpayer 123.45.6789 claim EITC?",
        "Does 123456789 qualify?",
        "Does EIN 12-3456789 qualify?",
        "Send answer to preparer@example.org",
        "My phone is 555-234-5678, can they file HoH?",
        "My client Jane Doe needs help with EITC.",
        "What should a taxpayer at 123 Main Street do?",
      ]) {
        const res = await fetch(`${baseUrl}/api/assistant/ask`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ question }),
        });
        assert.equal(res.status, 422);
        const body = (await res.json()) as { code: string };
        assert.equal(body.code, "PRIVACY_BLOCKED");
      }
    });

    it("blocks uncued person names before retrieval and does not echo the question", async () => {
      personNameDecision = true;
      const question = "Can Jane qualify for the Earned Income Tax Credit?";

      const res = await fetch(`${baseUrl}/api/assistant/ask`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question }),
      });

      assert.equal(res.status, 422);
      assert.deepEqual(await res.json(), {
        error:
          "Your question or earlier conversation may include a taxpayer or client name, street address, taxpayer ID, email, or phone number. Remove those details or clear the conversation and try again. Automatic checks may miss some details.",
        code: "PRIVACY_BLOCKED",
      });
      assert.deepEqual(screenedInputs, [[question]]);
    });

    it("fails closed before retrieval when the name detector is unavailable", async () => {
      personNameDecision = new Error("Failed while analyzing Jane Example.");
      const question = "Can Jane qualify for the Earned Income Tax Credit?";

      const res = await fetch(`${baseUrl}/api/assistant/ask`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question }),
      });

      assert.equal(res.status, 503);
      const body = (await res.json()) as { error: string; code: string };
      assert.equal(body.code, "PRIVACY_SCREENING_UNAVAILABLE");
      assert.match(body.error, /was not sent to the model/i);
      assert.doesNotMatch(JSON.stringify(body), /Jane/);
      assert.deepEqual(screenedInputs, [[question]]);
    });

    it("returns 503 DB_NOT_CONFIGURED when database is unconfigured", async () => {
      const res = await fetch(`${baseUrl}/api/assistant/ask`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: "What is the qualifying relative gross income limit?" }),
      });
      assert.equal(res.status, 503);
      const body = (await res.json()) as { code: string };
      assert.equal(body.code, "DB_NOT_CONFIGURED");
    });

    it("returns no_matching_evidence when no records match the question", async () => {
      stubNeonQueries(async (sql) => {
        if (sql.includes("FROM tax_seasons")) return { rows: [{ tax_year: 2026 }] };
        return { rows: [] };
      });

      const res = await fetch(`${baseUrl}/api/assistant/ask`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: "Completely unrelated maritime salvage question?" }),
      });
      assert.equal(res.status, 200);
      const parsed = AskAssistantResponse.parse(await res.json());
      assert.equal(parsed.status, "no_matching_evidence");
      assert.equal(parsed.answer, null);
      assert.deepEqual(parsed.evidence, []);
    });

    it("returns provider_not_configured with grounded evidence when no LLM key is set", async () => {
      stubNeonQueries(async (sql) => {
        if (sql.includes("FROM tax_seasons")) return { rows: [{ tax_year: 2026 }] };
        if (sql.includes("FROM tax_parameters")) {
          return {
            rows: [
              {
                id: "qr-2026",
                parameter_key: "qualifying_relative_gross_income_limit",
                label: "Qualifying relative gross income limit",
                jurisdiction: "federal",
                tax_year: 2026,
                effective_from: "2026-01-01",
                effective_to: null,
                value_text: "$5,300",
                unit: "USD",
                authority_citation: "Rev. Proc. 2025-32",
                authority_url: "https://www.irs.gov/pub/irs-drop/rp-25-32.pdf",
                verified_on: "2026-02-01",
                notes: "Annual gross income test for qualifying relative dependents.",
              },
            ],
          };
        }
        return { rows: [] };
      });

      const res = await fetch(`${baseUrl}/api/assistant/ask`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          question: "What is the 2026 qualifying relative gross income limit?",
          taxYear: 2026,
        }),
      });
      assert.equal(res.status, 200);
      const parsed = AskAssistantResponse.parse(await res.json());
      assert.equal(parsed.status, "provider_not_configured");
      assert.equal(parsed.answer, null);
      assert.equal(parsed.evidence.length, 1);
      assert.equal(parsed.evidence[0]?.label, "S1");
      assert.match(parsed.evidence[0]?.text ?? "", /\$5,300/);
      assert.match(parsed.message, /Automated answers are unavailable/);
      assert.doesNotMatch(parsed.message, /credential|secret/i);
    });
  });

  describe("POST /api/assistant/ask/stream", () => {
    let personNameDecision: boolean | Error;
    let screenedInputs: string[][];

    beforeEach(() => {
      personNameDecision = false;
      screenedInputs = [];
      mock.method(assistantPersonNameDetector, "detect", async (texts: string[]) => {
        screenedInputs.push(texts);
        if (personNameDecision instanceof Error) throw personNameDecision;
        return personNameDecision;
      });
    });

    it("screens current and earlier conversation text before opening the event stream", async () => {
      personNameDecision = true;
      const payload = {
        question: "What credit applies?",
        history: [{ question: "Can Jane qualify?", answer: "The sources do not say." }],
      };

      const res = await fetch(`${baseUrl}/api/assistant/ask/stream`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });

      assert.equal(res.status, 422);
      assert.notEqual(res.headers.get("content-type"), "text/event-stream; charset=utf-8");
      assert.equal(((await res.json()) as { code: string }).code, "PRIVACY_BLOCKED");
      assert.deepEqual(screenedInputs, [[
        payload.question,
        payload.history[0].question,
        payload.history[0].answer,
      ]]);
    });

    it("returns a retryable screening error before sending stream headers", async () => {
      personNameDecision = new Error("Analyzer unavailable.");

      const res = await fetch(`${baseUrl}/api/assistant/ask/stream`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: "What is the qualifying relative gross income limit?" }),
      });

      assert.equal(res.status, 503);
      assert.notEqual(res.headers.get("content-type"), "text/event-stream; charset=utf-8");
      assert.equal(((await res.json()) as { code: string }).code, "PRIVACY_SCREENING_UNAVAILABLE");
    });
  });

  describe("GET /api/assistant/rules and POST /api/assistant/evaluate-rule", () => {
    beforeEach(() => {
      mock.method(assistantPersonNameDetector, "detect", async () => false);
    });

    it("returns the active rule catalog with available tax years", async () => {
      stubNeonQueries(async (sql) => {
        if (sql.includes("FROM tax_seasons")) {
          return { rows: [{ tax_year: 2026, is_active: true }, { tax_year: 2025, is_active: false }] };
        }
        return { rows: [] };
      });

      const res = await fetch(`${baseUrl}/api/assistant/rules`);
      assert.equal(res.status, 200);
      const body = (await res.json()) as { activeTaxYear: number; taxYears: number[]; rules: unknown[] };
      assert.equal(body.activeTaxYear, 2026);
      assert.deepEqual(body.taxYears, [2026, 2025]);
      assert.equal(body.rules.length, 18);
    });

    it("blocks personal details on POST /api/assistant/evaluate-rule", async () => {
      const res = await fetch(`${baseUrl}/api/assistant/evaluate-rule`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ruleId: "standard_deduction",
          taxYear: 2026,
          facts: { note: "SSN 123-45-6789" },
        }),
      });
      assert.equal(res.status, 422);
      assert.equal(((await res.json()) as { code: string }).code, "PRIVACY_BLOCKED");
    });

    it("evaluates a deterministic rule trace using live DB parameters and attaches ruleTrace to /ask", async () => {
      stubNeonQueries(async (sql) => {
        if (sql.includes("FROM tax_seasons")) {
          return { rows: [{ tax_year: 2026, is_active: true }] };
        }
        if (sql.includes("FROM tax_parameters")) {
          return {
            rows: [
              {
                id: "std-mfj-2026",
                parameter_key: "standard_deduction_mfj_qss",
                label: "Standard deduction: Married Filing Jointly",
                jurisdiction: "US-FED",
                tax_year: 2026,
                effective_from: "2026-01-01",
                effective_to: "2026-12-31",
                value_type: "currency",
                value_numeric: 32200,
                value_text: "$32,200",
                unit: "USD",
                authority_citation: "IRC 63(c)(2); Rev. Proc. 2025-32",
                authority_url: "https://www.irs.gov/pub/irs-drop/rp-25-32.pdf",
                verified_on: "2026-12-16",
                notes: "Basic standard deduction for MFJ.",
              },
              {
                id: "add-married-2026",
                parameter_key: "additional_standard_deduction_married",
                label: "Additional standard deduction (age 65+ or blind): married",
                jurisdiction: "US-FED",
                tax_year: 2026,
                effective_from: "2026-01-01",
                effective_to: "2026-12-31",
                value_type: "currency",
                value_numeric: 1650,
                value_text: "$1,650 per condition",
                unit: "USD",
                authority_citation: "IRC 63(f); Rev. Proc. 2025-32",
                authority_url: "https://www.irs.gov/pub/irs-drop/rp-25-32.pdf",
                verified_on: "2026-12-16",
                notes: "Additional deduction for married seniors.",
              },
            ],
          };
        }
        return { rows: [] };
      });

      const evalRes = await fetch(`${baseUrl}/api/assistant/evaluate-rule`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ruleId: "standard_deduction",
          taxYear: 2026,
          facts: { filingStatus: "mfj", age: 67, spouseAge: 66 },
        }),
      });
      assert.equal(evalRes.status, 200);
      const evalBody = (await evalRes.json()) as {
        ruleTrace: { ruleId: string; verdictStatus: string; headline: string };
      };
      assert.equal(evalBody.ruleTrace.ruleId, "standard_deduction");
      assert.equal(evalBody.ruleTrace.verdictStatus, "determined_pass");
      assert.match(evalBody.ruleTrace.headline, /\$35,500/);

      const askRes = await fetch(`${baseUrl}/api/assistant/ask`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          question: "What is the standard deduction for Married Filing Jointly both age 65+?",
          taxYear: 2026,
          sourceScope: "guides_and_numbers",
        }),
      });
      assert.equal(askRes.status, 200);
      const askBody = AskAssistantResponse.parse(await askRes.json());
      assert.ok(askBody.ruleTrace);
      assert.equal(askBody.ruleTrace.ruleId, "standard_deduction");
      assert.match(askBody.ruleTrace.headline, /\$35,500/);
    });
  });
});

describe("API JSON error handling", () => {
  let server: Server;
  let baseUrl: string;

  before(async () => {
    const started = await startServer(app);
    server = started.server;
    baseUrl = started.baseUrl;
  });

  after(async () => {
    await stopServer(server);
  });

  it("returns 404 JSON for unknown GET /api routes", async () => {
    const res = await fetch(`${baseUrl}/api/does-not-exist`);
    assert.equal(res.status, 404);
    assert.match(res.headers.get("content-type") ?? "", /^application\/json\b/i);

    const body = await res.json();
    assert.deepEqual(body, {
      error: "API route not found.",
      code: "NOT_FOUND",
    });
  });

  it("returns 404 JSON for unknown POST /api routes with query strings", async () => {
    const res = await fetch(`${baseUrl}/api/unknown/nested?foo=bar`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ok: true }),
    });
    assert.equal(res.status, 404);
    assert.match(res.headers.get("content-type") ?? "", /^application\/json\b/i);

    const body = await res.json();
    assert.deepEqual(body, {
      error: "API route not found.",
      code: "NOT_FOUND",
    });
  });

  it("returns 400 JSON for malformed JSON request bodies", async () => {
    const res = await fetch(`${baseUrl}/api/errata/reports`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: '{"publication": "Pub 4012",',
    });
    assert.equal(res.status, 400);
    assert.match(res.headers.get("content-type") ?? "", /^application\/json\b/i);

    const rawText = await res.text();
    assert.doesNotMatch(rawText, /<html|<!doctype/i);
    assert.deepEqual(JSON.parse(rawText), {
      error: "Request body contains malformed JSON.",
      code: "INVALID_JSON",
    });
  });

  it("returns 413 JSON for oversized JSON payloads (> 64kb)", async () => {
    const oversizedPayload = JSON.stringify({
      publication: "Pub 4012",
      whatIsWrong: "x".repeat(70 * 1024),
    });

    const res = await fetch(`${baseUrl}/api/errata/reports`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: oversizedPayload,
    });
    assert.equal(res.status, 413);
    assert.match(res.headers.get("content-type") ?? "", /^application\/json\b/i);

    const rawText = await res.text();
    assert.doesNotMatch(rawText, /<html|<!doctype/i);
    assert.deepEqual(JSON.parse(rawText), {
      error: "Request body exceeds the 64kb size limit.",
      code: "PAYLOAD_TOO_LARGE",
    });
  });

  it("returns 413 JSON for oversized urlencoded payloads (> 64kb)", async () => {
    const oversizedForm = `data=${"a".repeat(70 * 1024)}`;

    const res = await fetch(`${baseUrl}/api/errata/reports`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: oversizedForm,
    });
    assert.equal(res.status, 413);
    assert.match(res.headers.get("content-type") ?? "", /^application\/json\b/i);

    const body = await res.json();
    assert.deepEqual(body, {
      error: "Request body exceeds the 64kb size limit.",
      code: "PAYLOAD_TOO_LARGE",
    });
  });
});

describe("API unexpected error handling", () => {
  let server: Server;
  let baseUrl: string;

  before(async () => {
    const testApp = express();
    testApp.use(express.json({ limit: "64kb" }));
    testApp.get("/api/boom-sync", () => {
      throw new Error("Sensitive internal sync failure");
    });
    testApp.get("/api/boom-async", async () => {
      throw new Error("Sensitive internal async failure");
    });
    testApp.use("/api", apiNotFoundHandler);
    testApp.use(errorHandler);

    const started = await startServer(testApp);
    server = started.server;
    baseUrl = started.baseUrl;
  });

  after(async () => {
    await stopServer(server);
  });

  it("returns 500 JSON without leaking stack traces or messages for synchronous throws", async () => {
    const res = await fetch(`${baseUrl}/api/boom-sync`);
    assert.equal(res.status, 500);
    assert.match(res.headers.get("content-type") ?? "", /^application\/json\b/i);

    const rawText = await res.text();
    assert.doesNotMatch(rawText, /Sensitive internal/i);
    assert.doesNotMatch(rawText, /\bat\s+.*:\d+:\d+/);
    assert.doesNotMatch(rawText, /<html|<!doctype/i);
    assert.deepEqual(JSON.parse(rawText), {
      error: "Internal server error.",
      code: "INTERNAL_SERVER_ERROR",
    });
  });

  it("returns 500 JSON without leaking stack traces or messages for async rejections", async () => {
    const res = await fetch(`${baseUrl}/api/boom-async`);
    assert.equal(res.status, 500);
    assert.match(res.headers.get("content-type") ?? "", /^application\/json\b/i);

    const rawText = await res.text();
    assert.doesNotMatch(rawText, /Sensitive internal/i);
    assert.doesNotMatch(rawText, /\bat\s+.*:\d+:\d+/);
    assert.doesNotMatch(rawText, /<html|<!doctype/i);
    assert.deepEqual(JSON.parse(rawText), {
      error: "Internal server error.",
      code: "INTERNAL_SERVER_ERROR",
    });
  });
});

describe("PUT /api/admin/home-tasks/order", () => {
  async function withSiteContentServer(
    query: QueryStub,
    authDeps: NonNullable<Parameters<typeof createSiteContentRouter>[0]>["authDeps"],
    run: (url: string) => Promise<void>,
  ) {
    const subApp = express();
    subApp.use(express.json());
    subApp.use(
      "/api",
      createSiteContentRouter({
        getPool: () => ({ query }) as never,
        authDeps,
      }),
    );
    const { server, baseUrl } = await startServer(subApp);
    try {
      await run(baseUrl);
    } finally {
      await stopServer(server);
    }
  }

  it("returns 401 when unauthenticated and 403 when signed in as a non-moderator member", async () => {
    await withSiteContentServer(
      async () => ({ rows: [] }),
      { getUserId: () => null },
      async (url) => {
        const res = await fetch(`${url}/api/admin/home-tasks/order`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ taskIds: ["task-scope"] }),
        });
        assert.equal(res.status, 401);
        const body = (await res.json()) as { code: string };
        assert.equal(body.code, "UNAUTHORIZED");
      },
    );

    await withSiteContentServer(
      async () => ({ rows: [] }),
      {
        getUserId: () => "user_member",
        getVerifiedEmails: async () => ["member@partner.org"],
        lookupModeratorRole: async () => null,
        lookupGroupsIoRole: async () => "member",
        hasGroupsIoConfig: () => true,
      },
      async (url) => {
        const res = await fetch(`${url}/api/admin/home-tasks/order`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ taskIds: ["task-scope"] }),
        });
        assert.equal(res.status, 403);
        const body = (await res.json()) as { code: string };
        assert.equal(body.code, "MODERATOR_REQUIRED");
      },
    );
  });

  it("rejects duplicate, missing, or unknown task IDs with 400", async () => {
    const moderatorAuth = {
      getUserId: () => "user_mod",
      getVerifiedEmails: async () => ["mod@partner.org"],
      lookupModeratorRole: async () => "moderator" as const,
      hasGroupsIoConfig: () => false,
    };

    await withSiteContentServer(
      async (sql) => {
        if (sql.includes("FROM site_prompts")) {
          return { rows: [{ id: "task-a" }, { id: "task-b" }] };
        }
        if (sql.includes("FROM tax_seasons")) {
          return { rows: [{ tax_year: 2026 }] };
        }
        return { rows: [] };
      },
      moderatorAuth,
      async (url) => {
        for (const payload of [
          { taskIds: [] },
          { taskIds: ["task-a", "task-a"] },
          { taskIds: ["task-a"] },
          { taskIds: ["task-a", "task-unknown"] },
        ]) {
          const res = await fetch(`${url}/api/admin/home-tasks/order`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          assert.equal(res.status, 400);
          const body = (await res.json()) as { code: string };
          assert.equal(body.code, "INVALID_HOME_TASK_ORDER");
        }
      },
    );
  });

  it("atomically updates sort_order for verified moderators and returns the reordered tasks", async () => {
    const tasks = [
      {
        id: "task-scope",
        label: "Check if we can prepare this return",
        href: "/guides/?topic=virtual-diy-and-scope&year=all",
        icon_name: "Check",
        sort_order: 1,
      },
      {
        id: "task-current-numbers",
        label: "Look up a {{active_tax_year}} number",
        href: "/guides/?topic=tax-law-and-forms",
        icon_name: "Search",
        sort_order: 2,
      },
      {
        id: "task-efile-reject",
        label: "Fix an e-file reject",
        href: "/guides/?topic=software-and-efile&year=all",
        icon_name: "FileText",
        sort_order: 3,
      },
    ];

    let capturedOrder: string[] | null = null;
    await withSiteContentServer(
      async (sql, values) => {
        if (sql.includes("SELECT id") && sql.includes("FROM site_prompts")) {
          return { rows: tasks.map((t) => ({ id: t.id })) };
        }
        if (sql.includes("FROM tax_seasons")) {
          return { rows: [{ tax_year: 2026 }] };
        }
        if (sql.includes("UPDATE site_prompts")) {
          const orderedIds = (values?.[0] as string[]) ?? [];
          capturedOrder = orderedIds;
          return {
            rows: orderedIds.map((id, idx) => {
              const found = tasks.find((t) => t.id === id)!;
              return { ...found, sort_order: idx + 1 };
            }),
          };
        }
        return { rows: [] };
      },
      {
        getUserId: () => "user_mod",
        getVerifiedEmails: async () => ["mod@partner.org"],
        lookupModeratorRole: async () => "moderator",
        hasGroupsIoConfig: () => false,
      },
      async (url) => {
        const res = await fetch(`${url}/api/admin/home-tasks/order`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            taskIds: ["task-efile-reject", "task-current-numbers", "task-scope"],
          }),
        });
        assert.equal(res.status, 200);
        const body = (await res.json()) as {
          homeTasks: { id: string; label: string; sortOrder: number }[];
        };
        assert.deepEqual(capturedOrder, [
          "task-efile-reject",
          "task-current-numbers",
          "task-scope",
        ]);
        assert.deepEqual(
          body.homeTasks.map((t) => ({ id: t.id, label: t.label, sortOrder: t.sortOrder })),
          [
            { id: "task-efile-reject", label: "Fix an e-file reject", sortOrder: 1 },
            { id: "task-current-numbers", label: "Look up a 2026 number", sortOrder: 2 },
            { id: "task-scope", label: "Check if we can prepare this return", sortOrder: 3 },
          ],
        );
      },
    );
  });
});

describe("GET /api/tipped-occupations", () => {
  afterEach(async () => {
    mock.restoreAll();
    await closeNeonPool();
    delete process.env.NEON_DATABASE_URL;
  });

  it("returns 503 when database is not configured", async () => {
    const savedDb = process.env.DATABASE_URL;
    const savedNeon = process.env.NEON_DATABASE_URL;
    delete process.env.DATABASE_URL;
    delete process.env.NEON_DATABASE_URL;
    await closeNeonPool();
    const { server, baseUrl } = await startServer(app);
    try {
      const res = await fetch(`${baseUrl}/api/tipped-occupations`);
      assert.equal(res.status, 503);
      const body = (await res.json()) as { code?: string };
      assert.equal(body.code, "DB_NOT_CONFIGURED");
    } finally {
      await stopServer(server);
      if (savedDb !== undefined) process.env.DATABASE_URL = savedDb;
      if (savedNeon !== undefined) process.env.NEON_DATABASE_URL = savedNeon;
    }
  });

  it("returns mapped TTOC rows with Cache-Control header", async () => {
    stubNeonQueries(() => ({
      rows: [
        {
          code: "101",
          category: "Beverage and food service",
          title: "Bartenders",
          description: "Mix and serve drinks or other refreshments to patrons.",
          examples: "Barkeep, mixologist",
          soc_codes: "35-3011",
          authority_citation: "26 CFR 1.224-1 (T.D. 10044)",
          authority_url:
            "https://www.irs.gov/forms-pubs/occupations-that-customarily-and-regularly-received-tips-on-or-before-dec-31-2024",
          verified_on: "2026-12-27",
        },
      ],
    }));
    const { server, baseUrl } = await startServer(app);
    try {
      const res = await fetch(`${baseUrl}/api/tipped-occupations`);
      assert.equal(res.status, 200);
      assert.equal(res.headers.get("cache-control"), "public, max-age=300");
      const body = (await res.json()) as {
        occupations: Array<{ code: string; socCodes: string; verifiedOn: string }>;
      };
      assert.equal(body.occupations.length, 1);
      assert.equal(body.occupations[0]?.code, "101");
      assert.equal(body.occupations[0]?.socCodes, "35-3011");
      assert.equal(body.occupations[0]?.verifiedOn, "2026-12-27");
    } finally {
      await stopServer(server);
    }
  });
});
