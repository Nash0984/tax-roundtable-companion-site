---
name: Deployment and database targets
description: Production hosting on Railway and live PostgreSQL database on Neon for Free Tax Prep Roundtable.
---

- Use the user's Neon PostgreSQL database (`tax-roundtable-site`, `neondb`) via the `NEON_DATABASE_URL` secret; never use Replit's built-in `DATABASE_URL`.
- Production deploys to Railway (project `free-tax-prep-roundtable`, service `tax-roundtable`, public domain `https://tax-roundtable-production.up.railway.app`) directly from the `main` branch of `Nash0984/tax-roundtable-companion-site`.

**Why:** The user standardized on Neon for persistence and Railway for evergreen, vendor-neutral hosting, and switched Railway from `railway-live` to `main` on 2026-12-15 to avoid branch drift.

**How to apply:** When adding migrations, environment variables, or deploying updates, target Neon (`NEON_DATABASE_URL`) and the `main` branch on Railway. Keep `.migration-backup/` untouched as read-only reference.
