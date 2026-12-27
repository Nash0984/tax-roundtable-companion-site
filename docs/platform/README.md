# Platform & Architecture

Free Tax Prep Roundtable is a volunteer reference website for members of the Free Tax Preparation Roundtable (VITA and TCE volunteer tax preparers). Volunteers can search guides, check IRS publication corrections, browse forms and desk aids, and query local guide passages without signing in.

## Monorepo Layout

The project is a pnpm workspace monorepo using Node.js 24 and TypeScript 5.9:

| Path | Package / Role | Stack |
| --- | --- | --- |
| `artifacts/tax-roundtable/` | Public web app and moderator desk | React 19, Vite 7, Wouter, TanStack Query, Tailwind CSS v4, USWDS-based styles |
| `artifacts/api-server/` | Backend HTTP API | Express 5, Pino HTTP logging, Zod request validation, `pg` connection pool |
| `lib/db/` | Database connection, SQL migrations, and verified reference seeds | Google Cloud SQL for PostgreSQL 16 (legacy Neon fallback), SQL migrations in `lib/db/migrations/` |
| `lib/api-spec/` | OpenAPI 3.1 specification and Orval codegen config | OpenAPI 3.1.0 (`openapi.yaml`), Orval |
| `lib/api-zod/` | Generated Zod schemas from OpenAPI | TypeScript, Zod |
| `lib/api-client-react/` | Generated React Query API client | TypeScript, React Query |
| `.migration-backup/` | Read-only archive of the original Next.js/Vercel repository | Next.js App Router (reference only — do not edit) |

## Core Architectural Principles

1. **Primary-source verification**: Every guide, tax parameter, and publication correction links directly to official `https://` IRS primary sources.
2. **Strict privacy by design**: No Roundtable list messages are displayed or stored. Taxpayer IDs (SSN, ITIN, EIN), email addresses, and phone numbers are blocked on both the client and the server.
3. **Human-in-the-loop publishing**: Member-submitted errata reports and automated job outputs enter the moderator queue (`status = 'Reported'`, `show_on_site = false`) and never appear publicly until a moderator verifies them.
4. **Effective-dated relational data**: Tax seasons, parameters, publications, guides, and corrections are stored in PostgreSQL (`lib/db/migrations/0002-relational-reference-schema.sql`) with explicit tax years, effective dates, and review triggers.

## Where to Go Next

- [Local Development](local-development.md) — Install dependencies, configure environment variables, and run or build the workspace.
- [Frontend & Guide Search](frontend-and-search.md) — Route map, data loading, and the in-memory BM25 guide search engine.
- [Privacy & Security](privacy-and-security.md) — PII blocking rules, log scrubbing, and URL validation controls.
