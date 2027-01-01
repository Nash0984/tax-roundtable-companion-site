---
description: Architecture, database, privacy, product scope, and verification rules for Free Tax Prep Roundtable.
---

# Free Tax Prep Roundtable (`tax-roundtable-companion-site`)

A live, PostgreSQL-backed reference site for VITA and TCE volunteers, providing IRS-based how-to guides, publication corrections, forms and desk aids, effective-dated tax year parameters, and guide passage search.

## Monorepo Layout

- `artifacts/api-server` (`@workspace/api-server`) — Express 5 API server (`pg` Pool via `@workspace/db/neon`, Zod validation, Pino logging, port `8080`).
- `artifacts/pii-detector` — Private Python 3.12 Presidio sidecar for English and multilingual person-name screening.
- `artifacts/tax-roundtable` (`@workspace/tax-roundtable`) — React 19 + Vite 8 + TanStack Query + Wouter + Tailwind CSS v4 + USWDS web app (port `20756`).
- `artifacts/tax-roundtable-mobile` (`@workspace/tax-roundtable-mobile`) — Expo / React Native mobile companion app.
- `lib/db` (`@workspace/db`) — PostgreSQL connection pool (`src/neon.ts`), SQL migrations (`migrations/`), and seeds (`seeds/`).
- `lib/api-spec`, `lib/api-zod`, `lib/api-client-react` — shared API schema, Zod validators, and React Query client.
- `scripts` (`@workspace/scripts`) — maintenance and validation scripts (`validate:gitbook`, `export:sample-guides`).

## Toolchain & Package Manager

- Use **`pnpm` 10 (`10.26.1`)** and **Node.js 26 (`>=26 <27`, `.nvmrc`)** (matches `Dockerfile`, `package.json`, `README.md`, and `.github/workflows/ci.yml`). Never run `npm install` or `yarn` (`preinstall` blocks them).
- **Never disable `minimumReleaseAge: 1440`** in `pnpm-workspace.yaml` (supply-chain protection).

## Database & Deployment Invariants

- **Single live database**: Uses Google Cloud SQL for PostgreSQL 16 (`tax-roundtable-prod:us-east1:tax-roundtable-db`, database `tax_roundtable`, user `roundtable_app`) mounted via Secret Manager (`DATABASE_URL=database-url:latest`; legacy `NEON_DATABASE_URL` fallback remains supported in `lib/db/src/neon.ts`). Do not assume or create a separate development database unless explicitly requested.
- **Explicit failure over silent fallback**: When `DATABASE_URL` (and `NEON_DATABASE_URL`) is missing or PostgreSQL is unreachable, the API must return HTTP `503` and the UI must show a clear error banner rather than falling back to stale sample data.
- **Database updates apply on deploy**: The server applies pending SQL before listening (`APPLY_DB_UPDATES=true`, set in the `Dockerfile`), and a failure rolls back and stops the new revision. Append every new `.sql` file to `lib/db/src/update-list.ts`, keep it compatible with the version already serving, and never edit a file that has run. See `docs/operations/deployment-and-runbook.md`.
- **Production deployment & CI**: GitHub Actions CI (`.github/workflows/ci.yml`) runs the full verification suite including PostgreSQL 16 + pgvector DB update tests (`DB_UPDATES_TEST_URL`) on every push and pull request. Merging or pushing to `main` automatically runs Cloud Build trigger `rmgpgab-tax-roundtable-us-east1-Nash0984-tax-roundtable-compoqt` and deploys to Google Cloud Run (project `tax-roundtable-prod`, service `tax-roundtable`, region `us-east1`, custom domain `https://tax-roundtable.cloud.run`, `--memory=1Gi`, Cloud SQL socket attached, secrets via Cloud Secret Manager) using `Dockerfile` and `.gcloudignore`.
- **Authentication**: Uses Firebase Auth (Google Sign-In, `FIREBASE_PROJECT_ID=tax-roundtable-prod`) with Bearer ID tokens verified against Google's JWKS in `artifacts/api-server/src/lib/partner-auth.ts`, then matched against Groups.io (`GROUPS_IO_API_KEY`) and the `moderators` table.

## Product & Privacy Invariants

- **Zero hardcoded dates, years, or lists**: Active tax season, available tax years, topic areas, starter sets, home tasks, assistant starter prompts, Groups.io link, site copy, and review-due status must all be driven from PostgreSQL.
- **Privacy protection on client and server**: Taxpayer IDs (SSN/ITIN/EIN), email addresses, and phone numbers are blocked before search or errata submission (`artifacts/tax-roundtable/src/privacy/find-taxpayer-id-numbers.ts` and `artifacts/api-server/src/lib/privacy.ts`). Never weaken these filters.
- **Assistant name screening**: Where `PRESIDIO_ANALYZER_URL` is set, the API screens the current question and supplied conversation history with the private Presidio sidecar before retrieval or model calls. The sidecar returns only a boolean, receives traffic over loopback, and does not log or persist request text. English and multilingual spaCy models are MIT-licensed; do not replace them with a GPL-licensed model without legal approval.
- **Verified HTTPS links only**: External IRS publications and starter links must require `https://`.
- **Learning & RAG scope**: Cover both VITA/TCE volunteer workflows and broader individual-filing guidance, keeping official IRS requirements distinct from commercial examples.
- **Calendar scope**: National IRS tax dates and partner events only — never local site appointments or volunteer shifts (link to the official IRS VITA/TCE site locator separately).

## Build & Technical Gotchas

- `BASE_PATH` (e.g. `/`) is **required** for all Vite commands (`dev`, `build`, `preview`); `PORT` is **required** for `api-server` (`8080`) and for `vite dev`/`preview` (`20756`), but not for `vite build`.
- **Vite route metadata plugin**: Use `originalUrl` from the HTML transform context when present (history fallback can set `path` to `/index.html`), and keep the static route HTML emission in a `generateBundle` hook with `order: "post"`.

## Environment Configuration

See `.env.example` for the full list of variables read by active code (never commit `.env` or `.env.*`; mount production secrets via Cloud Secret Manager `--set-secrets`):

- **Core**: `DATABASE_URL` (Cloud SQL Unix socket or PostgreSQL TCP; `NEON_DATABASE_URL` fallback), `FIREBASE_PROJECT_ID`, `PORT`, `BASE_PATH`, `NODE_ENV`, `STATIC_PUBLIC_DIR`, `LOG_LEVEL`, `API_PROXY_TARGET` (default `http://localhost:8080`), `CORS_ALLOWED_ORIGINS`, `ENABLE_RATE_LIMIT_IN_TEST`, `APPLY_DB_UPDATES`, `DB_DIR` (folder holding `migrations/` and `seeds/`), `DB_UPDATES_TEST_URL` (throwaway PostgreSQL for the update tests, which skip without it).
- **Assistant privacy**: `PRESIDIO_ANALYZER_URL` points to the loopback Presidio sidecar (example `http://127.0.0.1:3000`). Without it, the pattern filter for names, IDs and contact details is the only screen. Once it is set, the API rejects non-loopback destinations and blocks assistant processing if the detector is unavailable.
- **Assistant LLM & Embeddings**: `LLM_PROVIDER` (`gemini`|`openai`|`anthropic`|`openai-compatible`), `LLM_MODEL`, `LLM_THINKING_LEVEL` (Gemini 3 and later, default `high`), `LLM_BASE_URL`, `LLM_ALLOWED_HOSTS`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_COMPATIBLE_API_KEY`, `EMBEDDING_PROVIDER` (`openai`|`gemini`), `EMBEDDING_MODEL`, `OPENAI_BASE_URL`, `GEMINI_BASE_URL`, `RULES_API_BASE_URL`, `RULES_API_ALLOWED_HOSTS`.
- **Groups.io**: `GROUPS_IO_API_KEY`, `GROUPS_IO_GROUP_NAME`, `GUIDE_SUGGESTION_THRESHOLD`.
- **Mobile (`@workspace/tax-roundtable-mobile`)**: `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_DOMAIN`, `PORT` (default `3000`, `24498` in dev), `BASE_PATH` (`/mobile/`).

## Verification Commands

```bash
bash .agents/scripts/env-setup.sh
./scripts/verify.sh
```

Individual commands (or `./scripts/verify.sh --fast` for audit + GitBook + typecheck):

```bash
pnpm run audit:deps
pnpm run validate:gitbook
pnpm run typecheck
pnpm run test
NODE_ENV=production pnpm --filter @workspace/api-server run build
NODE_ENV=production PORT=20756 BASE_PATH=/ pnpm --filter @workspace/tax-roundtable run build
```

GitHub Actions also installs the locked Python detector dependencies and runs its API and real-model tests on every push and pull request.
