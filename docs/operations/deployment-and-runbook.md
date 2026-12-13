# Deployment & Runbook

This runbook summarizes the production infrastructure requirements and operational guardrails for Free Tax Prep Roundtable.

## Storage Options: Neon PostgreSQL vs. Cloud Firestore

- **Relational PostgreSQL on Neon (current monorepo)**: Uses `NEON_DATABASE_URL` with the 14-table relational schema in `lib/db/migrations/0002-relational-reference-schema.sql` and verified reference seed data in `lib/db/seeds/0002-seed-verified-reference-data.sql`. Database connections stay strictly server-side inside `artifacts/api-server/`.
- **Legacy document store (`.migration-backup/`)**: Used either a single Postgres `documents` table on Neon (`DATABASE_URL`) or Cloud Firestore when `DATABASE_URL` was unset, with `firestore.rules` blocking all browser writes.

## Production Setup Checklist (Google Cloud + Integrations)

1. **Google Cloud project & APIs**: Enable Cloud Run, Cloud Build, Artifact Registry, Cloud Storage, Secret Manager, Cloud Scheduler, Identity Toolkit, Gmail, and Google Sheets APIs (plus Firestore if using the legacy store).
2. **Billing budget alert**: Configure a monthly budget alert (e.g., $1/month at 50%, 90%, and 100%) to verify free-tier sizing.
3. **Private Cloud Storage bucket**: Create a bucket for shared files with uniform bucket-level access and public access prevention enabled (`SHARED_FILES_BUCKET`).
4. **Service account**: Provision a single service account with least-privilege roles: Storage Object Admin (scoped to the shared-files bucket), Secret Manager Secret Accessor, Firebase Authentication Admin (and Cloud Datastore User if using Firestore).
5. **Errata_Master Google Sheet**: Create the `Errata_Master` tab with the 13 required headers documented in [Automation Jobs](automation-jobs.md), share it with the service account as Editor, and set `CORRECTIONS_SHEET_ID`.
6. **Moderator authentication**: Configure Firebase Authentication / Google Identity Platform with Google sign-in and add moderator accounts to the allowlist (`moderators` table). When hosting outside Google Cloud (such as Railway), provide the service account JSON key via `FIREBASE_SERVICE_ACCOUNT_JSON`.
7. **Gmail read-only OAuth**: Create a Desktop OAuth client with `gmail.readonly` scope for the Roundtable list mailbox and store `gmail-oauth-client-secret` and `gmail-oauth-refresh-token` in Secret Manager.
8. **Cloudflare Workers AI**: Create an API token with Workers AI Read/Edit permissions, store `cloudflare-api-token` in Secret Manager, and configure `CLOUDFLARE_ACCOUNT_ID`.
9. **Memory sizing**: Deploy the web service with at least **1 GiB memory** (`--memory 1Gi`). Load testing observed ~460 MB at 80 concurrent visitors, so 512 MiB is insufficient.
10. **Scheduled jobs**: Create Cloud Run jobs for `topic-reader`, `corrections-sync`, and `daily-checks` with Cloud Scheduler schedules:
    - `topic-reader`: `0 * * * *` (hourly)
    - `corrections-sync`: `*/15 * * * *` (every 15 minutes)
    - `daily-checks`: `0 5 * * *` (`America/New_York`)
11. **Request-log privacy filter**: In addition to application-level query stripping in `pino-http`, configure a Cloud Logging exclusion filter for request logs whose URL contains `/search/?q=` so no-JS search submissions never enter infrastructure logs.
