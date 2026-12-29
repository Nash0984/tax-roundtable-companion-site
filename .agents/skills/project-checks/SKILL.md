---
name: project-checks
description: >-
  Run the full Free Tax Prep Roundtable verification suite (dependency audit,
  GitBook docs validation, workspace typecheck, unit tests, and production
  builds for api-server and tax-roundtable). Use before opening a PR, merging
  to main, or deploying to Cloud Run.
---

# Project Verification Suite

Run the same checks enforced by `.github/workflows/ci.yml` before pushing or opening a PR.

## Prerequisites

- **Node.js 26** (`>=26 <27`, `.nvmrc`) and **`pnpm` 10 (`10.26.1`)**.
- Bootstrap Node 26, `pnpm@10.26.1`, and workspace dependencies idempotently via:

```bash
bash .agents/scripts/env-setup.sh
```

## Quick Run (Recommended)

Run the unified verification script (matches CI steps and supplies `BASE_PATH=/` for the Vite build):

```bash
./scripts/verify.sh
```

For fast inner-loop checks (audit, GitBook validation, and typecheck only):

```bash
./scripts/verify.sh --fast
```

## Individual Steps

1. **Audit dependencies** (fails on high/critical vulnerabilities):
   ```bash
   pnpm run audit:deps
   ```
2. **Validate GitBook docs** (`gitbook-docs.yaml`, content directories, and OpenAPI specs):
   ```bash
   pnpm run validate:gitbook
   ```
3. **Run workspace typecheck**:
   ```bash
   pnpm run typecheck
   ```
4. **Run workspace unit tests**:
   ```bash
   pnpm run test
   ```
5. **Verify production builds**:
   ```bash
   NODE_ENV=production pnpm --filter @workspace/api-server run build
   NODE_ENV=production BASE_PATH=/ pnpm --filter @workspace/tax-roundtable run build
   ```

## Notes

- All unit tests and builds above run without requiring `DATABASE_URL` (or the legacy `NEON_DATABASE_URL` fallback).
- Database migration and live-route integration tests run in GitHub Actions CI against a throwaway `pgvector/pgvector:pg16` service via `DB_UPDATES_TEST_URL`, and skip locally when `DB_UPDATES_TEST_URL` is unset. Never point `DB_UPDATES_TEST_URL` at the live Cloud SQL database.
- Never edit `.migration-backup/` or weaken `minimumReleaseAge: 1440` in `pnpm-workspace.yaml` to make checks pass.
- Pushing or merging to `main` automatically deploys to Google Cloud Run (`https://tax-roundtable.cloud.run`) via Cloud Build; verify `/api/healthz` after rollout.
