---
name: Deployment and database targets
description: Production hosting on Railway and live PostgreSQL database on Neon for Free Tax Prep Roundtable.
---

- Use the user's Neon PostgreSQL project (`tax-roundtable-site`, `neondb`) via the `NEON_DATABASE_URL` secret; never use Replit's built-in `DATABASE_URL`.
- The latest live inventory showed only one Neon branch, `development`; do not assume a separate production branch exists.
- Verify Neon’s live branch list before assigning database targets to Replit or Railway. The project instructions and older branch reports can diverge from the current account state.
- Production deploys to Railway (project `free-tax-prep-roundtable`, service `tax-roundtable`, public domain `https://taxroundtable.up.railway.app`) directly from the `main` branch of `Nash0984/tax-roundtable-companion-site`.

**Why:** The current Neon console screenshot and read-only branch inventory showed one active `development` branch, contradicting older notes about a separate production branch.

**How to apply:** Before changing credentials, migrating schema, or releasing to Railway, verify the project's active branches and confirm which environment uses each one. Keep `.migration-backup/` untouched as read-only reference.
