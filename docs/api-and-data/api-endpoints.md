# API Endpoints

All API routes are served by `artifacts/api-server/` under the `/api` mount path (`artifacts/api-server/src/app.ts`). Root `/livez`, `/healthz`, `/health`, and `/sitemap.xml` are also served directly.

> **OpenAPI 3.1 Specification**: [`lib/api-spec/openapi.yaml`](https://github.com/Nash0984/tax-roundtable-companion-site/blob/main/lib/api-spec/openapi.yaml) (registered in `gitbook-docs.yaml` as `tax-roundtable-api`) documents all **45 `/api/*` operations**, schemas, security requirements, and rate-limit responses. Regenerate TypeScript/Zod clients via `pnpm --filter @workspace/api-spec run codegen`.

## Conventions

- **Error envelope**: `{ "error": string, "code": string, "details"?: object }`. Database unavailability returns HTTP `503` (never silent stale fallback).
- **Correlation ID**: Every response includes `X-Request-Id`. Request logs strip query strings.
- **Caching**: Public reference payloads use `Cache-Control: public, max-age=30, stale-while-revalidate=120` (RFC 5861).
- **Authentication**: Protected routes require `Authorization: Bearer <firebase-id-token>` verified against Google's JWKS and matched against Groups.io / the `moderators` table.
- **Rate limiting**: Public write and assistant routes return HTTP `429` when throttled.
- **Taxpayer privacy**: Search, errata report, reject code, and assistant endpoints block SSN/ITIN/EIN, email, and phone patterns (`400 PII_BLOCKED` / `PERSONAL_DETAILS_BLOCKED`, or `422 PRIVACY_BLOCKED` on assistant endpoints).

## Health & Auth Config

| Method & Path | Auth | Purpose |
| --- | --- | --- |
| `GET /api/livez` (also `/livez`) | Public | Process liveness check without querying PostgreSQL (`200 { "status": "ok" }`). |
| `GET /api/healthz`, `GET /api/health` | Public | Server and PostgreSQL readiness check (`SELECT 1`), latency, and uptime (`200` / `503`). |
| `GET /api/auth/config` | Public | Public Firebase Web SDK config loaded lazily on sign-in pages (`503` if unset). |

## Public Site Data

The web app loads the lightweight shell on initial render and fetches heavier slices on demand. All split endpoints share a single 30-second server cache invalidated together on mutations.

| Method & Path | Purpose |
| --- | --- |
| `GET /api/site/shell` | Lightweight initial payload (~60 KB raw / ~12 KB brotli): chrome, tax seasons, topics, starter sets, files, guide summaries (no sections/sources), visible corrections, links, prompts, settings. |
| `GET /api/site/bootstrap` | Full legacy/mobile/search dataset including complete guide bodies, tax parameters, reject codes, IRS letters, search synonyms, and hot topics. |
| `GET /api/site/training` | Training steps, role paths, certification tracks, and `trainingReady`. |
| `GET /api/site/figures` | Active effective-dated tax parameters and search synonyms for `/figures/` and the front-desk triage tool. |
| `GET /api/site/letters-and-rejects` | Active IRS letters and TaxSlayer e-file reject codes for `/letters-and-rejects/`. |
| `GET /api/guides/:slug` | Single published guide with resolved sections, options, and primary sources (`404 GUIDE_NOT_FOUND` if missing). |
| `GET /api/parameters` | Filterable active tax parameters (`tax_year`, `jurisdiction`, `parameter_key`). |
| `GET /api/reject-codes` | Filterable active reject codes (`q`, `category`). |
| `GET /api/handouts` | Active printable handouts in display order (`steps`, `bullets`, `checklist`, `fields`, `table` sections). |
| `GET /api/immigration-statuses` | Active immigration statuses and refundable-credit outcomes for `/prwora/`. |
| `GET /api/tipped-occupations` | Active IRS Treasury Tipped Occupation Codes (TTOC, 26 CFR 1.224-1) for `/tools/?tab=tipped-jobs`. |
| `GET /api/pages` | Active structured information pages (`privacy`, `accessibility`). |
| `GET /api/hot-topics` | Aggregated Groups.io discussion topic signals across recent months. |

## Search & Tools

| Method & Path | Purpose |
| --- | --- |
| `GET /api/search?q=...` | Server-side search across guides, corrections, reject codes, and tax parameters. Blocks queries >200 chars or containing personal details. |
| `POST /api/tools/vin-decode` | Decodes a 17-character VIN via NHTSA vPIC (`POST` body keeps VINs out of URL logs). |

## Errata & Feedback

| Method & Path | Rate Limit | Purpose |
| --- | --- | --- |
| `GET /api/errata` | — | Visible IRS publication corrections (`taxYear`, `status` filters). |
| `GET /api/errata/feed.xml` | — | RSS 2.0 XML feed of visible publication corrections. |
| `POST /api/errata/reports` | `429` | Submit a correction report (`https://` source URLs only; privacy-filtered; queued as `Reported`). |
| `POST /api/guides/:slug/helpful` | `429` | Atomically increment anonymous `helpful_yes` or `helpful_no` on a published guide. |

## Calendar & Partner Events

| Method & Path | Auth | Purpose |
| --- | --- | --- |
| `GET /api/calendar` | Public | National IRS tax dates/milestones, approved partner events, and IRS site locator URL. |
| `GET /api/partner-events/access` | Optional Bearer | Returns partner verification status, role, and organization domain. |
| `GET /api/partner-events/mine` | Verified Partner | Lists events submitted by the authenticated partner. |
| `POST /api/partner-events` | Verified Partner (`429`) | Submits a pending partner event (IANA time zone, HTTPS URL, privacy-filtered). |

## Tax Law Assistant

| Method & Path | Rate Limit | Purpose |
| --- | --- | --- |
| `GET /api/assistant/status` | — | LLM provider configuration, corpus counts, and embedded chunk totals. |
| `POST /api/assistant/ask` | `429` | Grounded single-turn Q&A with deterministic figure and citation verification (`422` on PII). |
| `POST /api/assistant/ask/stream` | `429` | Server-Sent Events (`text/event-stream`) streaming evidence, token deltas, and final verified answer (supports up to 3 history turns). |

## Moderator & Admin Endpoints

All routes below require a verified moderator or admin Firebase Bearer JWT (`401 UNAUTHORIZED` / `403 MODERATOR_REQUIRED`):

| Method & Path | Purpose |
| --- | --- |
| `GET /api/site/settings`, `PUT /api/site/settings` | Read and update authoritative site text and HTTPS Groups.io link. |
| `GET /api/site/moderator` | Operational desk dataset: guides, drafts, review queue, all corrections, home tasks, topic signals, suggestions, sync state. |
| `PUT /api/admin/home-tasks/order` | Save exact display order of active homepage tasks. |
| `GET /api/admin/reject-codes` | List active and inactive reject codes plus tax years. |
| `POST /api/admin/reject-codes` | Create a reject code (`409` on duplicate). |
| `PATCH /api/admin/reject-codes/:code` | Update an existing reject code. |
| `POST /api/admin/reject-codes/:code/deactivate` | Hide a reject code from public lookup. |
| `POST /api/admin/sync/groupsio` | Trigger Groups.io topic signal sync (`maxPages` 1–50). |
| `GET /api/admin/irs-calendar-milestones` | List all IRS calendar milestones and tax years. |
| `POST /api/admin/irs-calendar-milestones` | Create an IRS calendar milestone (official `irs.gov` HTTPS URL required). |
| `PATCH /api/admin/irs-calendar-milestones/:id` | Update an IRS calendar milestone. |
| `POST /api/admin/irs-calendar-milestones/:id/deactivate` | Hide an IRS calendar milestone. |
| `GET /api/admin/partner-events` | List partner event review queue (`pending`, `approved`, `rejected`). |
| `POST /api/admin/partner-events/:id/review` | Approve or reject a partner event submission (`reason` required on reject). |
