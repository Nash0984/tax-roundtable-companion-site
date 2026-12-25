---
name: Deployment and database targets
description: Production hosting on Google Cloud Run and live PostgreSQL database on Neon for Free Tax Prep Roundtable.
---

- Use the user's Neon PostgreSQL project (`tax-roundtable-site`, `neondb`) via the `NEON_DATABASE_URL` secret; never use Replit's built-in `DATABASE_URL`.
- The application has no separate development version; do not assume or create a development database branch for it.
- Use the user's Neon PostgreSQL project (`tax-roundtable-site`, `neondb`) via the `NEON_DATABASE_URL` secret for the live application; never use Replit's built-in `DATABASE_URL`.
- Production deploys to Google Cloud Run (project `tax-roundtable-prod`, service `tax-roundtable`, region `us-east1`, public URL `https://tax-roundtable.cloud.run`) from the `main` branch of `Nash0984/tax-roundtable-companion-site`.

**Why:** The user clarified on 2026-12-22 that this application has no development version. A standard practice is not permission to create additional environments or branches.

**How to apply:** Treat this as a single live application/database target unless the user explicitly requests a separate environment. Keep `.migration-backup/` untouched as read-only reference.
