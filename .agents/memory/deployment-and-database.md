---
name: Deployment and database targets
description: Production hosting and live PostgreSQL database on Google Cloud Run and Cloud SQL for Free Tax Prep Roundtable.
---

- The live PostgreSQL database is Cloud SQL for PostgreSQL 16 (instance `tax-roundtable-prod:us-east1:tax-roundtable-db`, database `tax_roundtable`, user `roundtable_app`), mounted through Secret Manager as `DATABASE_URL=database-url:latest`. The legacy `NEON_DATABASE_URL` fallback remains supported in `lib/db/src/neon.ts`.
- The application has no separate development version; do not assume or create a development database branch for it.
- Production deploys to Google Cloud Run (project `tax-roundtable-prod`, service `tax-roundtable`, region `us-east1`, public URL `https://tax-roundtable.cloud.run`) from the `main` branch of `Nash0984/tax-roundtable-companion-site`.

**Why:** The user clarified on 2026-12-22 that this application has no development version. A standard practice is not permission to create additional environments or branches.

**How to apply:** Treat this as a single live application/database target unless the user explicitly requests a separate environment. Keep `.migration-backup/` untouched as read-only reference.
