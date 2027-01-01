# Free Tax Prep Navigator

Independent field reference, effective-dated tax figures, and cited IRS guidance for free community tax preparation volunteers, including VITA, TCE, and partner programs.

Live site: [https://free-tax-prep-navigator.cloud.run](https://free-tax-prep-navigator.cloud.run)

## What It Includes

- **Cited Volunteer Reference**: 22 published guides, 21 verified IRS publication corrections, 204+ effective-dated tax parameters, 35 e-file reject codes, 20 IRS letter explainers, LITC/TAS referrals (`/taxpayer-resources/`), and refundable credits eligibility check (`/prwora/`) served from PostgreSQL.
- **Grounded Q&A Assistant**: Gemini-backed answers with citation, figure, and quote verification against 3,961 indexed IRS publication and VITA alert chunks (PostgreSQL full-text search + pgvector hybrid retrieval).
- **Interactive Zero-PII Tools**: 18 calculators and checklists on `/tools/` (categorized into Intake and scope, Family and credits, and Income and deductions), full-text fuzzy code search, and bilingual English/Spanish printable handouts with print language toggle.
- **Offline-Ready PWA and Mobile Companion App**: Web service worker (`public/sw.js`) caches read-only reference data offline with an accessible status banner; native Android/iOS companion app lives in `artifacts/tax-roundtable-mobile` with discovery page `/mobile/` and `/.well-known/assetlinks.json`.
- **Volunteer Walkthrough**: Embedded accessible Able Player 1080p site walkthrough.
- **Operational Probes**: `/api/healthz` (database connectivity and latency), `/api/livez` (process liveness), `/.well-known/security.txt`, and OpenAPI 3.1 route documentation.

## Architecture

| Layer | Technology |
| --- | --- |
| Hosting | Google Cloud Run (`tax-roundtable-prod`, service `tax-roundtable`, region `us-east1`) |
| Database | Cloud SQL for PostgreSQL 16 (`tax_roundtable`) with pgvector |
| Runtime | Node.js 26 (`>=26 <27`), TypeScript, Express 5 API server, React 19 + Vite web app |
| Mobile App | Expo / React Native (`artifacts/tax-roundtable-mobile`, `com.taxroundtable.mobile`) |
| Package Manager | `pnpm@10.26.1` (pinned via `packageManager` and enforced by `preinstall`) |
| Secrets | Google Secret Manager (`DATABASE_URL=database-url:latest`) |
| AI Assistant | Gemini (`gemini-4-hydrogen`) over hybrid PostgreSQL FTS + pgvector RAG |

Note: This repository runs a **single live environment** (no separate dev database branch).

## Local Development and Checks

Requires Node.js 26 (`>=26 <27`) and `pnpm@10.26.1`.

```bash
pnpm install --frozen-lockfile
./scripts/verify.sh
```

Useful maintenance scripts from `package.json`:

- `./scripts/verify.sh` (or `./scripts/verify.sh --fast`): Runs dependency audit, GitBook validation, typecheck, unit tests, and production builds.
- `pnpm run build`: Runs `typecheck` across the workspace, then builds every package.
- `pnpm run typecheck`: Type-checks the monorepo.
- `pnpm test`: Runs test suites across packages.
- `pnpm run validate:gitbook`: Validates GitBook documentation links and structure.
- `pnpm run audit:deps`: Runs `pnpm audit --audit-level=high`.
- `pnpm run format:check` / `pnpm run format`: Checks or formats files with Prettier.

See [CONTRIBUTING.md](./CONTRIBUTING.md) for development standards and [SECURITY.md](./SECURITY.md) for vulnerability reporting.

## API Highlights

| Endpoint | Purpose |
| --- | --- |
| `GET /api/healthz` | Readiness probe checking PostgreSQL connection and latency |
| `GET /api/livez` | Liveness probe for Cloud Run |
| `GET /api/site/shell` | Lightweight initial shell payload (navigation, topics, settings, guide summaries) |
| `GET /api/site/figures` | Tax-year parameters and numeric figures slice |
| `GET /api/site/letters-and-rejects` | IRS letters and e-file reject codes slice |
| `GET /api/site/training` | Training steps and role paths slice |
| `GET /api/guides/:slug` | Single published guide by slug |
| `GET /api/site/bootstrap` | Legacy combined payload (kept for compatibility; prefer split endpoints above) |
| `GET /api/search?q=<term>` | Full-text search across guides, corrections, reject codes, and tax parameters |
| `GET /api/tipped-occupations` | IRS Tipped Occupations (TTOC) lookup API |
| `GET /api/assistant/status` | Assistant configuration, active tax year, and RAG corpus counts |
| `POST /api/assistant/ask` | Grounded Q&A endpoint with privacy filtering and rate limiting |

## Clean-Room and Privacy Standards

- All volunteer reference prose, tables, and assets are authored clean-room from primary IRS publications, notices, and regulations. Do not copy prose, branding, or assets from third-party volunteer reference sites.
- Never submit SSNs, ITINs, EINs, email addresses, or phone numbers to `/api/search` or `/api/assistant/ask`; both endpoints actively reject detected PII.
- External links in live reference data point strictly to primary or vetted public resources (`irs.gov`, `vita.taxslayerpro.com`, `linklearncertification.com`, and partner tools).

## Deployment

Production deploys to Google Cloud Run at `https://free-tax-prep-navigator.cloud.run`. Before merging changes to `main`:

1. Verify `pnpm test`, `pnpm run build`, and `pnpm run audit:deps` pass locally and in CI.
2. Avoid changing existing JSON contract keys or enum values without updating Zod schemas and tests together.
3. Confirm `/api/healthz`, `/api/livez`, and `/api/assistant/status` return HTTP 200 after rollout.
