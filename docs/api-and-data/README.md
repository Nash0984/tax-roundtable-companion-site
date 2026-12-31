# Data & API Reference

This space documents the Google Cloud SQL for PostgreSQL 16 relational schema (`lib/db/`) and the Express HTTP API (`artifacts/api-server/`).

## Components

| Package | Location | Purpose |
| --- | --- | --- |
| `@workspace/api-server` | `artifacts/api-server/` | Express 5 server mounted at `/api` serving public bootstrap data, moderator data, tax parameter queries, helpfulness votes, and errata reports |
| `@workspace/db` | `lib/db/` | PostgreSQL `pg.Pool` connection helper (`src/neon.ts`), relational SQL migrations (`migrations/`), and verified seed data (`seeds/`) |
| `@workspace/api-spec` | `lib/api-spec/` | OpenAPI 3.1.0 specification (`openapi.yaml`), registered in `gitbook-docs.yaml` as `tax-roundtable-api` |
| `@workspace/api-zod` | `lib/api-zod/` | Generated Zod validation types from OpenAPI |
| `@workspace/api-client-react` | `lib/api-client-react/` | Generated React Query hooks from OpenAPI |

## Database Connection Pooling

`getNeonPool()` in `lib/db/src/neon.ts` reads `DATABASE_URL` (with legacy `NEON_DATABASE_URL` fallback) and caches a `pg.Pool` instance with:

- `max`: `DB_POOL_MAX` (default `5`, clamped `1..50`)
- `idleTimeoutMillis`: `30000` (30 seconds)
- `connectionTimeoutMillis`: `10000` (10 seconds)

If `DATABASE_URL` (and legacy `NEON_DATABASE_URL`) is missing or blank, `getNeonPool()` throws `NeonNotConfiguredError` (`code: "DB_NOT_CONFIGURED"`), which API routes translate into HTTP `503`.

## Standard Error Codes

| HTTP Status | Error Code | Meaning |
| --- | --- | --- |
| `400` | `PII_BLOCKED` | Submitted text matched an SSN, ITIN, EIN, email address, or phone number pattern |
| `400` | — | Request body or query parameters failed Zod validation |
| `404` | — | Target published guide was not found |
| `503` | `DB_NOT_CONFIGURED` | `DATABASE_URL` (and legacy `NEON_DATABASE_URL`) is not configured |
| `400` | `PERSONAL_DETAILS_BLOCKED` | Search text matched a personal detail pattern |
| `503` | `DATABASE_UNAVAILABLE` | Search or errata could not reach a configured database |
| `503` | `DATABASE_ERROR` | A search or errata query failed |
| `500` | `DB_ERROR` | Unexpected PostgreSQL query failure elsewhere (details logged server-side) |

## Contents

- [Database Schema](database-schema.md) — Complete reference for the core schema and summary of all 36 application tables (plus `schema_migrations`), constraints, and indexes.
- [API Endpoints](api-endpoints.md) — Request/response documentation for every route in `artifacts/api-server/`.
