---
name: project-checks
description: >-
  Run the full Free Tax Prep Roundtable verification suite (dependency audit,
  GitBook docs validation, workspace typecheck, unit tests, and production
  builds for api-server and tax-roundtable). Use before opening a PR, merging
  to main, or deploying to Railway.
---

# Project Verification Suite

Run the same checks enforced by `.github/workflows/ci.yml` before pushing or opening a PR.

## Prerequisites

- Ensure dependencies are installed with `pnpm` 10 (`10.26.1` via Corepack) to match `pnpm-lock.yaml`:

```bash
pnpm install --frozen-lockfile
```

## Steps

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
   NODE_ENV=production PORT=20756 BASE_PATH=/ pnpm --filter @workspace/tax-roundtable run build
   ```

## Notes

- All unit tests and builds above run without requiring `NEON_DATABASE_URL`.
- Never edit `.migration-backup/` or weaken `minimumReleaseAge` in `pnpm-workspace.yaml` to make checks pass.
- Production deploys automatically to Railway (`taxroundtable.up.railway.app`) from `main`; verify `/api/healthz` after a deploy.
