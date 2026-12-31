# Onboarding & Cloud Readiness

Snapshot of `Nash0984/tax-roundtable-companion-site` onboarding conducted on **2026-12-28 / 2026-12-29** from `main` (`9dba9b5`), grounded in the Google Cloud Well-Architected Framework skills (`google-cloud-waf-operational-excellence`, `google-cloud-waf-security`) and `google-cicd-pipeline-design`.

> **Updated Status (2026-12-29):** The PR triage list below reflects the 2026-12-28 onboarding snapshot and is kept as historical context. Since then, PRs #80 through #100 have merged (including onboarding, Drive VITA tools and rules sync, accessibility/SEO/UX polish, bilingual search, Android mobile companion integration, pnpm/Dependabot alignment, PWA offline service worker, Vite 8 / major upgrades, repository hardening, modularization, CodeQL + Playwright smoke tests, rate-limiting/ReDoS fixes in PR #99, and content fixes in PR #100). Owner-gated GitHub and Google Cloud hardening items remain applicable until executed.

## Verified Baseline

- **Toolchain:** Node.js `26` (`.nvmrc`, bootstrapped via `.agents/scripts/env-setup.sh`) and `pnpm@10.26.1` (preserving `minimumReleaseAge: 1440` and `patchedDependencies`).
- **Live Production (`tax-roundtable-prod`):**
  - `GET https://tax-roundtable.cloud.run/api/healthz` → HTTP `200` (`"status":"ok","database":"connected","dbLatencyMs":31`)
  - `GET https://tax-roundtable.cloud.run/api/assistant/status` → HTTP `200` (`"providerConfigured":true,"provider":"gemini","model":"gemini-4-hydrogen","activeTaxYear":2026,"publishedGuidesCount":22,"verifiedCorrectionsCount":21,"taxParametersCount":200,"ragChunksCount":3961,"embeddedChunksCount":3961`)
  - Cloud Run service `tax-roundtable` (`us-east1`): `1Gi` memory, `1000m` CPU, `minScale=1`, `maxScale=20`, startup probe `/healthz`, liveness probe `/livez`, custom domain `tax-roundtable.cloud.run` ready and routable, public `allUsers` invoker.
  - Cloud SQL `tax-roundtable-db` (`us-east1`): PostgreSQL 16 + pgvector, `db-g1-small`, `ZONAL`, automated daily backups (`04:00` UTC, 7 retained).
  - Cloud Monitoring: 5 active alerting policies + uptime check (`Roundtable Health Check (/api/healthz)`) and `_Default` sink exclusion `exclude-search-query-urls`.
- **Changes Landed in This Onboarding Branch (`chore/onboard-product-github-gcp`):**
  - Bootstrapped idempotent Node 26 + `pnpm@10.26.1` setup via `.agents/scripts/env-setup.sh` and updated `.agents/environment.json`.
  - Fixed failing `main` CI security audit (`52427194917`) by adding `"node-forge@<1.5.0": "^1.5.0"` under `overrides:` in `pnpm-workspace.yaml` (resolves `GHSA-9qhm-wq3j-j774` and `GHSA-q5xr-2c22-5qfr` cleanly without breaking `patchedDependencies`).
  - Added `.agents/hooks.json`, `.agents/hooks/pre-tool-guard.mjs`, and `scripts/src/agent-hooks.test.ts` (blocks `npm`/`yarn`, confirms `git push` and mutating `gcloud` commands).
  - Added `.agents/skills/gcp-release-ops/SKILL.md` and refreshed `.agents/skills/project-checks/SKILL.md`, `.agents/memory/deployment-and-database.md`, and `.agents/memory/MEMORY.md`.
  - Fixed `scripts/verify.sh` (supplies `BASE_PATH="${BASE_PATH:-/}"` for Vite builds), fixed the Node 26 step label in `.github/workflows/ci.yml`, and added `.github/CODEOWNERS` and `.github/PULL_REQUEST_TEMPLATE.md`.
  - Aligned `AGENTS.md`, [Local Development](../platform/local-development.md), and [Deployment & Runbook](../operations/deployment-and-runbook.md) with Node 26, active GitHub Actions CI, and the live `^main$` Cloud Build auto-deploy trigger.

## Owner-Gated GitHub Actions (Not Mutated Automatically)

1. **Enable branch protection / ruleset on `main` (High Priority):**
   - Currently `main` has **no branch protection or rulesets** (`404 Branch not protected`), so failing CI commits merged to `main` still trigger Cloud Build auto-deploy directly to production.
   - Require pull requests, block force-push and branch deletion, and require status check: `Audit dependencies, validate GitBook, typecheck, tests, and production builds`.
2. **Remove stale legacy Neon Actions secret/variable:**
   - Remove unused `NEON_API_KEY` secret and `NEON_PROJECT_ID` (`green-darkness-84186847`) variable in GitHub repository settings.
3. **Triage open PRs after merging this onboarding PR:**
   - **PR #69** (`node-forge` 1.5.0): superseded by the clean `overrides:` fix in this branch (Dependabot broke `patchedDependencies` in `pnpm-lock.yaml`). Close after merge.
   - **PR #77** (`NotFoundPage` / `PrworaPage` split): conflicting with `main` and failing `Run workspace typecheck`. Rebase and fix before merge.
   - **PR #79** (`GuideIndexPage` / `GuideDetailPage` split): CI green, conflicting with `main`. Rebase before merge.
   - **PR #71** (26 minor/patch updates): CI failing; verify `patchedDependencies` in `pnpm-lock.yaml` after rebasing on `main`.
   - **Major bumps (PRs #72–#75):** plan separately (`firebase` 13, `vite` 8, `sass` 2, `framer-motion` 15).

## Owner-Gated Google Cloud Hardening (`tax-roundtable-prod`)

No live Google Cloud resources were modified during onboarding. All commands below were validated against `gcloud help` (SDK `596.0.2`). Review blast radius and confirm explicitly before running any command.

### 1. Cloud SQL Hardening (`tax-roundtable-db`)

Current gaps found: `deletionProtectionEnabled: false`, PITR not enabled, `sslMode: ALLOW_UNENCRYPTED_AND_ENCRYPTED` (public IP open to unencrypted connections), no explicit Query Insights or maintenance window.

```bash
gcloud sql instances patch tax-roundtable-db \
  --project=tax-roundtable-prod \
  --deletion-protection \
  --enable-point-in-time-recovery \
  --ssl-mode=ENCRYPTED_ONLY \
  --insights-config-query-insights-enabled \
  --maintenance-window-day=SUN \
  --maintenance-window-hour=7 \
  --quiet
```

- **Risk note:** Verify Cloud SQL Auth Proxy / Unix socket connectivity is unaffected before applying `--ssl-mode=ENCRYPTED_ONLY` (Cloud Run attaches via the Cloud SQL Unix socket connector, which encrypts traffic). Confirm storage headroom supports 7 days of PITR write-ahead logs.

### 2. Zero-Trust Least-Privilege Service Accounts (`google-cloud-waf-security`)

Current gap found: Cloud Run service `tax-roundtable` (public `allUsers`) **and** the Cloud Build deploy trigger both run as `388959868944-compute@developer.gserviceaccount.com`, which holds project-wide `roles/editor` and `roles/run.admin`.

```bash
# Create dedicated runtime and deployer service accounts
gcloud iam service-accounts create roundtable-runtime \
  --project=tax-roundtable-prod \
  --display-name="Roundtable Cloud Run Runtime" \
  --quiet

gcloud iam service-accounts create roundtable-deployer \
  --project=tax-roundtable-prod \
  --display-name="Roundtable Cloud Build Deployer" \
  --quiet

# Grant least-privilege runtime roles
for ROLE in roles/cloudsql.client roles/logging.logWriter roles/monitoring.metricWriter roles/cloudtrace.agent; do
  gcloud projects add-iam-policy-binding tax-roundtable-prod \
    --member="serviceAccount:roundtable-runtime@tax-roundtable-prod.iam.gserviceaccount.com" \
    --role="$ROLE" --quiet
done

# Grant per-secret read access only to active runtime secrets
for SECRET in database-url firebase-web-api-key gemini-api-key GROUPS_IO_API_KEY; do
  gcloud secrets add-iam-policy-binding "$SECRET" \
    --project=tax-roundtable-prod \
    --member="serviceAccount:roundtable-runtime@tax-roundtable-prod.iam.gserviceaccount.com" \
    --role="roles/secretmanager.secretAccessor" --quiet
done

# Switch Cloud Run service to the dedicated runtime SA
gcloud run services update tax-roundtable \
  --project=tax-roundtable-prod --region=us-east1 \
  --service-account="roundtable-runtime@tax-roundtable-prod.iam.gserviceaccount.com" \
  --quiet
```

- Grant `roundtable-deployer` only `roles/artifactregistry.writer`, `roles/run.developer`, `roles/iam.serviceAccountUser` (scoped to `roundtable-runtime`), and `roles/logging.logWriter`, update trigger `f0ee3a44-6dd3-4fc4-a11d-b9ee87ace00b` via `gcloud builds triggers update github` (`--region=global --service-account=...`), verify a deploy succeeds, and only then remove `roles/editor` and `roles/run.admin` from `388959868944-compute@developer.gserviceaccount.com` via `gcloud projects remove-iam-policy-binding`.

### 3. Artifact Registry Lifecycle & Orphan Cleanup (`google-cloud-waf-operational-excellence`)

Current gaps found: `us-east1/cloud-run-source-deploy` has no cleanup policies, and `northamerica-northeast2/cloud-run-source-deploy` holds 4 old unused images.

```bash
# Preview a cleanup policy with --dry-run (safe; does not delete images)
gcloud artifacts repositories set-cleanup-policies cloud-run-source-deploy \
  --project=tax-roundtable-prod --location=us-east1 \
  --policy=cleanup-policy.json --dry-run --quiet

# Delete orphaned northamerica-northeast2 repository only after confirming nothing references it
gcloud artifacts repositories delete cloud-run-source-deploy \
  --project=tax-roundtable-prod --location=northamerica-northeast2 --quiet
```

### 4. CI/CD Supply Chain & Binary Authorization (`google-cicd-pipeline-design`)

The current `^main$` trigger uses an inline Cloud Build configuration without `requestedVerifyOption: VERIFIED` or Binary Authorization. Recommended progression:

1. Move the inline build steps to a version-controlled `cloudbuild.yaml` with `options.requestedVerifyOption: VERIFIED` (SLSA provenance) and point the trigger at it:
   ```bash
   gcloud builds triggers update github rmgpgab-tax-roundtable-us-east1-Nash0984-tax-roundtable-compoqt \
     --project=tax-roundtable-prod --region=global \
     --build-config=cloudbuild.yaml --quiet
   ```
2. Separate the **build** stage from the **deploy** stage (Cloud Build emits `built-by-cloud-build` attestations only after image build completion).
3. Import a Binary Authorization policy requiring the `built-by-cloud-build` attestor — start in **`DRYRUN_AUDIT_LOG_ONLY`** mode before enforcing **`ENFORCED_BLOCK_AND_AUDIT_LOG`**:
   ```bash
   gcloud container binauthz policy import binauthz-policy.yaml \
     --project=tax-roundtable-prod --strict-validation --quiet

   gcloud run services update tax-roundtable \
     --project=tax-roundtable-prod --region=us-east1 \
     --binary-authorization=default --quiet
   ```

### 5. API Surface Hygiene

Audit and optionally disable unused enabled APIs in `tax-roundtable-prod` (such as deprecated `containerregistry.googleapis.com` and unused `bigquery*`, `dataform.googleapis.com`, and `dataplex.googleapis.com`) once confirmed nothing outside this repository depends on them.
