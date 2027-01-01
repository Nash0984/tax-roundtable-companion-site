# Deployment & Runbook

This runbook summarizes the production infrastructure requirements and operational guardrails for Free Tax Prep Navigator.

## Database Updates on Deploy

The server applies pending files from `lib/db/migrations/` and `lib/db/seeds/` before it starts listening. Nobody runs SQL by hand. The image sets `APPLY_DB_UPDATES=true`.

- **Order**: `lib/db/src/update-list.ts` lists every file in the order it runs.
- **Record**: each file that ran is named in `schema_migrations` and never runs again.
- **Two starts at once**: a PostgreSQL advisory lock makes the second copy wait, then find nothing to do.
- **One transaction**: all pending files commit together or not at all.
- **Older files**: on the existing database, files up to seed 0015 are recorded without running, after a query confirms their tables or rows exist. Seed 0016 runs. The two handout files run only if their table or rows are absent.

### Adding an update

1. Add the `.sql` file to `migrations/` or `seeds/` with a file name no other update uses.
2. Append it to the end of `update-list.ts`, without `alreadyApplied`.
3. Keep it compatible with the version already serving, which keeps running while the update applies and after a rollback. Add columns and tables first, and remove them in a later deploy.
4. Do not use statements that cannot run in a transaction, such as `CREATE INDEX CONCURRENTLY`.
5. Run the tests against a throwaway PostgreSQL 16 with pgvector (never the live database):

```bash
DB_UPDATES_TEST_URL=postgresql://postgres@localhost:5432/postgres pnpm --filter @workspace/db run test
```

Never edit a file that has already run. Add a new one.

### When an update fails

The new revision exits before listening, so Cloud Run fails the deploy and the previous revision keeps serving. The database is unchanged. Find the file and the PostgreSQL message:

```bash
gcloud run services logs read tax-roundtable --project tax-roundtable-prod --region us-east1 --limit 50
```

| Log message | Cause | Fix |
| --- | --- | --- |
| `Database update <file>: <error>` | The SQL failed. | Correct the file and deploy again. |
| `does not show these older files as applied` | A table or row from an older file is absent. | Find out why. If the file never ran, run it once by hand. If the row was removed on purpose, insert the file name into `schema_migrations`. |
| `permission denied` or `must be owner of` | `roundtable_app` lacks a right on that object. | Grant the right or transfer ownership once, as the database administrator, then deploy again. |
| `must be owner of table` on a new file | The file alters a table that an administrator made. | Put the new columns in a table of their own, as `0017-tax-number-topics.sql` does. The database tests check this. |
| `canceling statement due to lock timeout` | Live traffic held a table for over 60 seconds. | Deploy again. |

If the database is unreachable at startup, the server still starts, returns HTTP 503 and retries the updates every minute. Check the logs for `database unreachable` after a deploy.

## Continuous Deployment (`main` → Cloud Run)

Every push or merge to `main` on `Nash0984/tax-roundtable-companion-site` automatically executes Cloud Build trigger `rmgpgab-tax-roundtable-us-east1-Nash0984-tax-roundtable-compoqt` (`projects/tax-roundtable-prod/locations/global/triggers/f0ee3a44-6dd3-4fc4-a11d-b9ee87ace00b`):

- Builds the root `Dockerfile` and pushes to `us-east1-docker.pkg.dev/tax-roundtable-prod/cloud-run-source-deploy/tax-roundtable-companion-site/tax-roundtable:<COMMIT_SHA>`.
- Runs `gcloud run services update tax-roundtable --platform=managed --region=us-east1 --quiet` with the new image digest/tag.
- **Before merging:** GitHub Actions CI (`.github/workflows/ci.yml`) runs separately from Cloud Build. Confirm it is green first.

## Assistant Privacy Detector

The self-hosted Presidio detector in `artifacts/pii-detector/` catches names the pattern filter misses. It needs about 1.1 GB of memory (measured January 1, 2027). The assistant uses it once it is set up as a private Cloud Run sidecar on the `tax-roundtable` service:

- Build the detector image from `artifacts/pii-detector/Dockerfile`; its Python and model dependencies are pinned in `pyproject.toml` and `uv.lock`.
- Keep the Node API as the only ingress container. The detector listens on port `3000`; use its `/healthz` startup probe and make the API container depend on the detector.
- Set `PRESIDIO_ANALYZER_URL=http://127.0.0.1:3000` on the API container. The API rejects any non-loopback detector URL and returns `503` without retrieval or model calls if screening is unavailable.
- The English and multilingual spaCy models are MIT-licensed. Do not add the GPL-licensed Spanish model without legal approval.
- The detector returns only a yes/no result and does not log or persist request text. Allocate and verify enough memory for both models, then measure sidecar memory and request latency before increasing the API service's maximum scale; the sidecar memory is billed for every API instance.

The sidecar is not set up yet. Until `PRESIDIO_ANALYZER_URL` is set, the pattern filter is the only name check. After it is set, a detector that fails blocks assistant questions with a retryable error.

## Nightly Source Check

The job downloads every source cited by a tax number, guide or publication correction. Changed or unreachable sources appear under "Changed sources" on the moderator desk. The desk warns when no run has finished for 48 hours.

Create it once, after a deploy that contains `dist/jobs/source-check.mjs`:

```bash
IMAGE=$(gcloud run services describe tax-roundtable --project tax-roundtable-prod --region us-east1 --format='value(spec.template.spec.containers[0].image)')

gcloud run jobs create source-check --project tax-roundtable-prod --region us-east1 \
  --image "$IMAGE" --command node --args dist/jobs/source-check.mjs \
  --set-secrets DATABASE_URL=database-url:latest \
  --set-cloudsql-instances tax-roundtable-prod:us-east1:tax-roundtable-db \
  --memory 2Gi --task-timeout 6600 --max-retries 1

# Run it once. The first run records what each source says and raises nothing.
gcloud run jobs execute source-check --project tax-roundtable-prod --region us-east1 --wait

gcloud run jobs add-iam-policy-binding source-check --project tax-roundtable-prod --region us-east1 \
  --member serviceAccount:388959868944-compute@developer.gserviceaccount.com --role roles/run.invoker

gcloud scheduler jobs create http source-check-nightly --project tax-roundtable-prod --location us-east1 \
  --schedule '0 6 * * *' --time-zone America/New_York --http-method POST \
  --uri https://run.googleapis.com/v2/projects/tax-roundtable-prod/locations/us-east1/jobs/source-check:run \
  --oauth-service-account-email 388959868944-compute@developer.gserviceaccount.com
```

Then add a step to the Cloud Build trigger, after the service update, so the job runs the new code:

```bash
gcloud run jobs update source-check --region us-east1 --image <the image built in this run>
```

## Assistant Evaluation

After each production deploy, the "Assistant evaluation" workflow asks the live assistant 28 fixed volunteer questions. The run summary lists each result. It fails when an expected source is not retrieved, a raw `{{param:...}}` placeholder appears, or fewer than 40% of questions get a checked answer.

Run it by hand with `node scripts/src/assistant-eval.ts`. The questions are in `scripts/src/assistant-eval.json`. To ask 28 others, start the workflow by hand and pick `assistant-eval-second-set.json`. Each run costs 28 model questions, and the assistant allows 30 in 15 minutes.

## Storage Options: Cloud SQL PostgreSQL vs. Legacy Stores

- **Relational PostgreSQL on Google Cloud SQL (current monorepo)**: Uses `DATABASE_URL` (with legacy `NEON_DATABASE_URL` fallback in `lib/db/src/neon.ts`) against Cloud SQL for PostgreSQL 16 (`tax-roundtable-prod:us-east1:tax-roundtable-db`, database `tax_roundtable`), with the relational schema starting in `lib/db/migrations/0002-relational-reference-schema.sql` and verified reference seed data starting in `lib/db/seeds/0002-seed-verified-reference-data.sql`. Database connections stay strictly server-side inside `artifacts/api-server/`.
- **Legacy document store (archived in Git history)**: Used either a single Postgres `documents` table on Neon (`DATABASE_URL`) or Cloud Firestore when `DATABASE_URL` was unset, with `firestore.rules` blocking all browser writes.

## Production Setup Checklist (Google Cloud + Integrations)

> **Status in `tax-roundtable-prod` (audited 2026-12-28):** Items 1, 2 (billing enabled), 6 (Firebase Auth + `GROUPS_IO_API_KEY` + Gemini `gemini-4-hydrogen`), 9 (1 GiB, `min-instances=1`, `/healthz` startup + `/livez` liveness probes), 10 (`db-g1-small`), and 12 (`exclude-search-query-urls` sink exclusion) are active today, along with the 5 Cloud Monitoring policies and uptime check below. Items 3, 5, 7, 8, and 11 (`SHARED_FILES_BUCKET`, `Errata_Master` sheet, Gmail read-only OAuth, Cloudflare Workers AI, and scheduled Cloud Run jobs `topic-reader`/`corrections-sync`/`daily-checks`) are planned/reference automation items not currently deployed in `tax-roundtable-prod`.

1. **Google Cloud project & APIs**: Enable Cloud Run, Cloud Build, Artifact Registry, Cloud Storage, Secret Manager, Cloud Scheduler, Identity Toolkit, Gmail, and Google Sheets APIs (plus Firestore if using the legacy store).
2. **Billing budget alert**: Configure a monthly budget alert (e.g., $1/month at 50%, 90%, and 100%) to verify free-tier sizing.
3. **Private Cloud Storage bucket** *(planned/legacy reference)*: Create a bucket for shared files with uniform bucket-level access and public access prevention enabled (`SHARED_FILES_BUCKET`).
4. **Service account**: Provision a dedicated least-privilege runtime service account (in place of the default compute SA) with only the roles required by active services (`cloudsql.client`, per-secret `secretmanager.secretAccessor`, `logging.logWriter`, `monitoring.metricWriter`, `cloudtrace.agent`).
5. **Errata_Master Google Sheet** *(planned/legacy reference)*: Create the `Errata_Master` tab with the 13 required headers listed in `docs/internal/automation-jobs.md`, share it with the service account as Editor, and set `CORRECTIONS_SHEET_ID`.
6. **Moderator authentication**: Configure Firebase Authentication / Google Identity Platform with Google sign-in and add moderator accounts to the allowlist (`moderators` table). When hosting outside Google Cloud, provide the service account JSON key via `FIREBASE_SERVICE_ACCOUNT_JSON`.
7. **Gmail read-only OAuth** *(planned/legacy reference)*: Create a Desktop OAuth client with `gmail.readonly` scope for the Roundtable list mailbox and store `gmail-oauth-client-secret` and `gmail-oauth-refresh-token` in Secret Manager.
8. **Cloudflare Workers AI** *(planned/legacy reference)*: Create an API token with Workers AI Read/Edit permissions, store `cloudflare-api-token` in Secret Manager, and configure `CLOUDFLARE_ACCOUNT_ID`.
9. **Memory sizing, warm instance & probes**: Deploy the web service with at least **1 GiB memory** (`--memory 1Gi`), `--min-instances=1`, HTTP startup probe on `/healthz` (checks PostgreSQL), and DB-independent HTTP liveness probe on `/livez` so Cloud SQL maintenance does not crash-loop containers. Load testing observed ~460 MB at 80 concurrent visitors, so 512 MiB is insufficient.
10. **Cloud SQL tier & connection pool**: `tax-roundtable-db` runs PostgreSQL 16 on `db-g1-small` (upgraded from `db-f1-micro` after a 96.7% memory alert). Each server instance caps its `pg` pool via `DB_POOL_MAX` (default `5`, clamped `1..50` in `lib/db/src/neon.ts`).
11. **Scheduled jobs** *(planned/legacy reference)*: Create Cloud Run jobs for `topic-reader`, `corrections-sync`, and `daily-checks` with Cloud Scheduler schedules:
    - `topic-reader`: `0 * * * *` (hourly)
    - `corrections-sync`: `*/15 * * * *` (every 15 minutes)
    - `daily-checks`: `0 5 * * *` (`America/New_York`)
12. **Request-log privacy filter**: In addition to application-level query stripping in `pino-http`, the `_Default` Cloud Logging sink applies exclusion `exclude-search-query-urls` (`(httpRequest.requestUrl:"/search/?" OR httpRequest.requestUrl:"/api/search?") AND httpRequest.requestUrl:"q="`) so search query strings never enter infrastructure logs.

## Monitoring & Alerts (`tax-roundtable-prod`)

Production alerting uses Google Cloud Monitoring (`app=tax-roundtable`, `env=prod`, `managed_by=gcloud`) with an email notification channel (`Roundtable Site Alerts (Email)`) and 30-minute auto-close on recovery.

- **Uptime check**: `Roundtable Health Check (/api/healthz)` polls `https://free-tax-prep-navigator.cloud.run/api/healthz` every 5 minutes (10s timeout, SSL validation on) from `USA_VIRGINIA`, `USA_IOWA`, and `USA_OREGON`, requiring HTTP `200` and `"database":"connected"`.

| Policy | Severity | Signal & Threshold | Triage |
| --- | --- | --- | --- |
| `Roundtable — Site & Database Uptime Check Failing` | `CRITICAL` | Availability: >1 US region failing for 5m | Check Cloud Run warnings/errors and Cloud SQL status; roll back if tied to a recent deploy. |
| `Roundtable — Cloud Run 5xx Error Spike` | `CRITICAL` | Errors: >5 HTTP `5xx` responses in 5m | Inspect 5xx/ERROR logs for DB, Secret Manager, or upstream failures. |
| `Roundtable — Cloud Run High Memory or CPU Saturation` | `WARNING` | Saturation: p95 memory or CPU >85% for 5m | Confirm >=1 GiB memory; lower concurrency or raise limits during peak season. |
| `Roundtable — Cloud SQL High CPU, Memory, or Disk Utilization` | `WARNING` | DB saturation: CPU >80%, memory >85%, or disk >85% for 5m | Check slow queries / pgvector jobs and `DB_POOL_MAX`; scale tier above `db-g1-small` if sustained. |
| `Roundtable — Cloud Run High Tail Latency (p95 > 15s)` | `WARNING` | Latency: p95 request latency >15s for 10m | Check `/api/healthz` `dbLatencyMs`, upstream APIs, and confirm `--min-instances=1` is active. |

Each alert policy embeds the exact diagnostic `gcloud logging read` command in its notification markdown. To inspect live state:

```bash
gcloud monitoring uptime list-configs --project=tax-roundtable-prod --limit=20 --quiet
gcloud monitoring policies list --project=tax-roundtable-prod --limit=20 --quiet
```

