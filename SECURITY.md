# Security Policy

## Reporting a Vulnerability

Do not open a public pull request or issue with sensitive vulnerability details.

Report security issues privately via GitHub Security Advisories:
https://github.com/Nash0984/tax-roundtable-companion-site/security/advisories/new

Our machine-readable security contact record is published at:
https://free-tax-prep-navigator.cloud.run/.well-known/security.txt

## Scope and Live Environment

- Production site and API: `https://free-tax-prep-navigator.cloud.run` (Google Cloud Run, `tax-roundtable-prod`, `us-east1`).
- Single live PostgreSQL 16 database (`tax_roundtable`). Do not run destructive testing or automated load tests against production.

## Zero-PII Boundary

Free Tax Prep Roundtable is a volunteer reference tool and does not prepare tax returns.

- Never submit real or sample taxpayer Social Security numbers (SSNs), ITINs, EINs, email addresses, or phone numbers to search, errata, calculators, or the Tax law assistant.
- Both client and server filters actively block personal details before processing (`artifacts/tax-roundtable/src/privacy/find-taxpayer-id-numbers.ts` and `artifacts/api-server/src/lib/privacy.ts`).

## Supply-Chain Controls

- Package installations require `pnpm@10.26.1` with `--frozen-lockfile`.
- `minimumReleaseAge: 1440` in `pnpm-workspace.yaml` enforces a 1-day cooling-off window for newly published npm packages.
- CI runs `pnpm audit --audit-level=high` on every pull request and push to `main`.
