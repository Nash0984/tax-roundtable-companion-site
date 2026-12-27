# Free Tax Prep Roundtable

A live, PostgreSQL-backed reference site for VITA and TCE volunteers, with IRS-based how-to guides, publication corrections, forms and desk aids, effective-dated tax year parameters, and guide passage search. The original imported Next.js/Vercel source remains untouched in `.migration-backup/`.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the Express API server (port 8080 via workflow `artifacts/api-server: API Server`)
- `pnpm --filter @workspace/tax-roundtable run dev` — run the Vite React web app (port 20756 via workflow `artifacts/tax-roundtable: web`)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run audit:deps` — check installed packages for high- or critical-severity vulnerabilities
- `pnpm run validate:gitbook` — validate `gitbook-docs.yaml` against the official GitBook Draft 2020-12 JSON Schema, content directories, OpenAPI specs, and site structure rules
- `pnpm --filter @workspace/scripts run test` — run script unit tests (`node:test`)
- `pnpm --filter @workspace/tax-roundtable run test` — run unit tests (`node:test`)
- `BASE_PATH=/ pnpm --filter @workspace/tax-roundtable run build` — production build for the web app

## Stack & Database

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Database: Google Cloud SQL for PostgreSQL 16 (`tax-roundtable-prod:us-east1:tax-roundtable-db`, database `tax_roundtable`), configured via `DATABASE_URL` (legacy `NEON_DATABASE_URL` fallback supported in `lib/db/src/neon.ts`)
- Migrations & seeds: tracked SQL sources live under `lib/db/migrations/` and `lib/db/seeds/`
- API server (`artifacts/api-server`): Express 5, `pg` Pool via `@workspace/db/neon`, Zod validation, Pino logging
- Web app (`artifacts/tax-roundtable`): React 19, Vite 7, TanStack Query, Wouter, Tailwind CSS v4, Lucide icons

## Where things live

- `lib/db/src/neon.ts` — PostgreSQL connection pool reading `DATABASE_URL` (with legacy `NEON_DATABASE_URL` fallback) and explicit `NeonNotConfiguredError`
- `lib/db/migrations/0002-relational-reference-schema.sql` — 14-table effective-dated relational schema (`tax_seasons`, `topic_areas`, `starter_sets`, `tax_parameters`, `publications`, `guides`, `pub_corrections`, `site_links`, `site_prompts`, `site_settings`, `sync_state`, `topic_signals`, `guide_suggestions`, `moderators`)
- `lib/db/migrations/0003-rag-chunks-pgvector.sql` — pgvector-backed IRS passage search and embedding checkpoints
- `artifacts/api-server/src/routes/site-content.ts` — live PostgreSQL endpoints (`/api/site/shell`, `/api/site/bootstrap`, `/api/site/moderator`, `/api/parameters`, `/api/guides/:slug/helpful`, `/api/errata/reports`)
- `artifacts/tax-roundtable/src/lib/site-data.tsx` — React Query data provider and API client
- `artifacts/tax-roundtable/src/pages/` — public pages (`public-pages.tsx`), guide passage search (`assistant-page.tsx`), and live read-only moderator desk (`admin-pages.tsx`)
- `artifacts/tax-roundtable/src/privacy/find-taxpayer-id-numbers.ts` and `artifacts/api-server/src/lib/privacy.ts` — client and server personal-details filters (block SSN/ITIN/EIN, email, and phone numbers)
- `.migration-backup/` — original imported GitHub/Vercel Next.js repository backup (read-only reference)

## Architecture decisions

- **Zero hardcoded dates, years, or lists**: Active tax season, available tax years, topic areas, starter sets, home tasks, assistant starter prompts, Groups.io link, site copy, and review-due status are all driven from PostgreSQL.
- **Explicit failure over silent fallback**: If `DATABASE_URL` (and legacy `NEON_DATABASE_URL`) is missing or PostgreSQL is unreachable, the API returns HTTP 503 and the UI displays a clear error banner rather than silently substituting stale sample data.
- **Verified HTTPS links only**: External IRS publications and starter links are validated to require `https://`.
- **Privacy protection on both client and server**: Taxpayer IDs, email addresses, and phone numbers are blocked before search or errata report submission.

## Gotchas

- Pass `BASE_PATH` when running `vite build` from the shell; `PORT` is only required when starting `vite dev` or `vite preview` (managed workflows inject both automatically).
- Do not edit `.migration-backup/`. Production deploys to Google Cloud Run (`tax-roundtable-prod` / `tax-roundtable`) directly from the `main` branch.
