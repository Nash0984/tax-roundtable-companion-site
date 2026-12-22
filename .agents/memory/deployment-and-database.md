---
name: Deployment and database targets
description: Production hosting on Railway and live PostgreSQL database on Neon for Free Tax Prep Roundtable.
---

- Use the user's Neon PostgreSQL project (`tax-roundtable-site`, `neondb`) via the `NEON_DATABASE_URL` secret; never use Replit's built-in `DATABASE_URL`.
- Neon project `tax-roundtable-site` (`green-darkness-84186847`) uses two branches:
  - `production` (`br-icy-breeze-amjzce8d`, endpoint `ep-morning-snow-ampyiy8y`) — default branch backing the live Railway deployment.
  - `development` (`br-calm-dawn-amcmlt6f`, endpoint `ep-gentle-moon-amny6i68`) — child branch for the Replit workspace and development testing.
- Always keep Railway pointed at `production` and the Replit workspace pointed at `development` so development tests and migrations never touch live data.
- Production deploys to Railway (project `free-tax-prep-roundtable`, service `tax-roundtable`, public domain `https://taxroundtable.up.railway.app`) directly from the `main` branch of `Nash0984/tax-roundtable-companion-site`.

**Why:** The current Neon console screenshot and read-only branch inventory showed one active `development` branch, contradicting older notes about a separate production branch.

**How to apply:** Before changing credentials, migrating schema, or releasing to Railway, verify the project's active branches and confirm which environment uses each one. Keep `.migration-backup/` untouched as read-only reference.
