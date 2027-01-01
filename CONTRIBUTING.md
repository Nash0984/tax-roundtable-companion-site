# Contributing to Free Tax Prep Roundtable

Thank you for helping improve Free Tax Prep Roundtable (`https://free-tax-prep-navigator.cloud.run`).

## Prerequisites

- **Node.js 26** (`>=26 <27`, see `.nvmrc`)
- **pnpm 10.26.1** (pinned via `packageManager` in `package.json`; `npm install` and `yarn` are blocked)

```bash
pnpm install --frozen-lockfile
```

## Verification Before Opening a Pull Request

Run the unified verification suite (dependency audit, GitBook docs validation, workspace typecheck, unit tests, and production builds):

```bash
./scripts/verify.sh
```

For quick checks while iterating (audit, GitBook validation, and typecheck):

```bash
./scripts/verify.sh --fast
```

Format changed files with Prettier as needed:

```bash
pnpm run format:check
pnpm run format
```

## Content, Privacy, and Architecture Standards

- **Clean-room IRS sourcing:** Author volunteer reference prose, tables, and assets from primary IRS publications, notices, and regulations using `https://` links only. Keep official IRS requirements distinct from commercial software examples.
- **Zero-PII protection:** Never weaken client or server privacy filters (`artifacts/tax-roundtable/src/privacy/find-taxpayer-id-numbers.ts` and `artifacts/api-server/src/lib/privacy.ts`). Never include real taxpayer data in code, tests, fixtures, or pull requests.
- **Database-driven values:** Do not hardcode active tax seasons, available tax years, topic areas, starter links, or review-due statuses in UI components; keep them in PostgreSQL.
- **Append-only database updates:** Add every new `.sql` migration or seed file to `lib/db/src/update-list.ts`, keep it compatible with the currently serving revision, and never edit a SQL file that has already run in production.
- **No direct pushes to `main`:** Merging or pushing to `main` automatically triggers Cloud Build and deploys live production on Google Cloud Run.
- **Supply-chain safety:** Do not disable `minimumReleaseAge: 1440` in `pnpm-workspace.yaml`.
