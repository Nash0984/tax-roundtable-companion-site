---
name: Deployment and database targets
description: Greenfield product scope, production hosting, Cloud Build auto-deploy trigger, and live PostgreSQL database on Google Cloud Run and Cloud SQL for Free Tax Prep Roundtable.
---

- The live PostgreSQL database is Cloud SQL for PostgreSQL 16 with pgvector (instance `tax-roundtable-prod:us-east1:tax-roundtable-db`, tier `db-g1-small`, region `us-east1`, database `tax_roundtable`, user `roundtable_app`), mounted through Secret Manager as `DATABASE_URL=database-url:latest`. The legacy `NEON_DATABASE_URL` fallback remains supported in `lib/db/src/neon.ts`.
- The application has no separate development version; do not assume or create a development database branch for it.
- Production deploys to Google Cloud Run (project `tax-roundtable-prod`, service `tax-roundtable`, region `us-east1`, custom domain `https://tax-roundtable.cloud.run`) from the `main` branch of `Nash0984/tax-roundtable-companion-site`.
- **Automatic production deployment:** Cloud Build trigger `rmgpgab-tax-roundtable-us-east1-Nash0984-tax-roundtable-compoqt` (`projects/tax-roundtable-prod/locations/global/triggers/f0ee3a44-6dd3-4fc4-a11d-b9ee87ace00b`) matches `^main$` and immediately builds and deploys every push or merge on `main` to `tax-roundtable`, **even if GitHub Actions CI failed** (until branch protection with required status checks is enabled on `main`).

**Why:** The user clarified on 2026-12-22 that this application has no development version, and onboarding audit on 2026-12-28 confirmed the live `^main$` Cloud Build trigger without branch protection.

**How to apply:** Treat this as a single live application/database target unless the user explicitly requests a separate environment. Always work on a feature branch, confirm CI is green and rollout intent is approved before merging to `main`, and verify `/api/healthz` after rollout.

## Greenfield scope

- This platform is greenfield. Do not preserve compatibility for hypothetical legacy users or other owners' work that does not exist here.

**Why:** The user stated this platform is greenfield and asked not to protect nonexistent third-party work.

**How to apply:** Prefer direct correction or removal of stale patterns over maintaining compatibility for an assumed installed base.
