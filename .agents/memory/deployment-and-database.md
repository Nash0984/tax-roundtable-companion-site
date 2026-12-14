---
name: Deployment and database targets
description: Production hosting on Railway and live PostgreSQL database on Neon for Free Tax Prep Roundtable.
---

- Use the user's Neon PostgreSQL database (`tax-roundtable-site`, `neondb`) via the `NEON_DATABASE_URL` secret; never use Replit's built-in `DATABASE_URL`.
- Production deploys to Railway (project `free-tax-prep-roundtable`, service `tax-roundtable`, public domain `https://tax-roundtable-production.up.railway.app`) from the `railway-live` branch of `Nash0984/tax-roundtable-companion-site`. Do not push to GitHub `main` without explicit user approval.

**Why:** The user explicitly standardized on Neon for persistence and Railway for evergreen, vendor-neutral hosting while keeping the original GitHub `main` branch and `.migration-backup/` untouched.

**How to apply:** When adding migrations, environment variables, or deploying updates, target Neon (`NEON_DATABASE_URL`) and the `railway-live` branch on Railway.
