# Local Development

## Prerequisites

- **Node.js 24**
- **pnpm** (enforced by the root `preinstall` script; `npm` and `yarn` are blocked)
- **PostgreSQL / Neon connection string** (`NEON_DATABASE_URL`) for live API and database queries

## Workspace Commands

Run all commands from the repository root:

| Command | Purpose |
| --- | --- |
| `pnpm install` | Install all monorepo workspace dependencies |
| `pnpm --filter @workspace/api-server run dev` | Start the Express API server in development mode |
| `pnpm --filter @workspace/tax-roundtable run dev` | Start the Vite web frontend in development mode |
| `pnpm run typecheck` | Run full TypeScript typechecking across libraries, artifacts, and scripts |
| `BASE_PATH=/ pnpm --filter @workspace/tax-roundtable run build` | Build the production web bundle (requires `BASE_PATH`; `PORT` is not needed for static builds) |

## Environment Variables

| Variable | Required For | Description |
| --- | --- | --- |
| `PORT` | Web dev/preview & API servers | Port the server binds to (injected automatically by managed workflows; not required for `vite build`) |
| `BASE_PATH` | Web build (`vite build`) | Base URL prefix for path-based routing (for example `/`) |
| `NEON_DATABASE_URL` | API server (`lib/db/src/neon.ts`) | PostgreSQL connection string for Neon. When unset, database endpoints return HTTP `503` with code `DB_NOT_CONFIGURED` |
| `SESSION_SECRET` | Session signing | Secret managed via workspace secrets (never committed to Git) |

## Database Migrations & Seeds

The relational schema and initial verified reference dataset live under `lib/db/`:

- Schema migration: `lib/db/migrations/0002-relational-reference-schema.sql`
- Reference seed data: `lib/db/seeds/0002-seed-verified-reference-data.sql`

See [Database Schema](../api-and-data/database-schema.md) in the Data & API Reference space for full table definitions and constraints.

## Repository Guardrails

- Do not modify files inside `.migration-backup/`; it is kept as a read-only reference archive of the original Next.js implementation.
- Never commit secrets, `.env` files, or credentials to the repository.
