---
name: Deployment and database targets
description: Production hosting on Railway and live PostgreSQL database on Neon for Free Tax Prep Roundtable.
---

- Use the user's Neon PostgreSQL project (`tax-roundtable-site`, `neondb`) via the `NEON_DATABASE_URL` secret; never use Replit's built-in `DATABASE_URL`.
- Neon branches are separated by environment: Replit development connects to the `development` branch, and Railway production connects to the dedicated `production` branch.
- Authentication uses Neon Auth (Managed Better Auth) enabled independently on both the `development` and `production` Neon branches, proxied through the API server at `/api/auth` and derived automatically from `NEON_DATABASE_URL` (overridable with `NEON_AUTH_URL`). Email verification (OTP) is required on both branches.
- Production deploys to Railway (project `free-tax-prep-roundtable`, service `tax-roundtable`, public domain `https://tax-roundtable-production.up.railway.app`) directly from the `main` branch of `Nash0984/tax-roundtable-companion-site`.

**Why:** The user standardized on Neon for persistence and authentication (switching from Clerk to Neon Auth on 2026-12-16) and Railway for evergreen, vendor-neutral hosting, switched Railway from `railway-live` to `main` on 2026-12-15 to avoid branch drift, and separated Neon into `development` and `production` branches on 2026-12-16 so development work never mutates live production data.

**How to apply:** Test and run new migrations against Replit's `development` Neon branch first, then apply verified migrations to the Neon `production` branch when releasing schema changes to Railway. Keep `.migration-backup/` untouched as read-only reference.
