# API Endpoints

All API routes are served by `artifacts/api-server/` under the `/api` mount path (`artifacts/api-server/src/app.ts`).

> **OpenAPI Specification**: `lib/api-spec/openapi.yaml` (registered in `gitbook-docs.yaml` as `tax-roundtable-api`) currently declares `/api/healthz`. The full set of live routes implemented in `artifacts/api-server/src/routes/` is documented below.

## Health

### `GET /api/healthz`
Returns server liveness status (`artifacts/api-server/src/routes/health.ts`).

- **Response `200 OK`**:
  ```json
  { "status": "ok" }
  ```

## Public Site Data

### `GET /api/site/bootstrap`
Fetches the full public dataset in parallel from Neon PostgreSQL (`artifacts/api-server/src/routes/site-content.ts`): active and historical `taxSeasons`, active `topics`, `starterSets`, active `parameters`, `files` (publications), published `guides` (with computed `reviewDue`), visible `corrections` (`show_on_site = true`), `correctionsSync` metadata, active `links`, active `prompts`, `trainingRoleOptions` (role `id` and `title` only), `settings`, `activeTaxYear`, and `contentAsOf`.

- **Response `200 OK`**: JSON payload with `source: "neon"` and `isSample: false`.
- **Errors**: `503` (`DB_NOT_CONFIGURED`), `500` (`DB_ERROR`).

### `GET /api/site/training`
Returns the training page data: `trainingSteps`, `trainingRoles` (with steps and resources), `trainingTracks`, and `trainingReady`. It is separate from the bootstrap payload because only `/training/` uses it. Both endpoints share one 30-second server cache.

- **Response `200 OK`**: JSON payload with the four training fields.
- **Errors**: `503` (`DB_NOT_CONFIGURED`), `500` (`DB_ERROR`).

### `GET /api/handouts`
Returns active printable handouts from the `handouts` table (`migrations/0013-handouts.sql`), in display order. Section kinds are `steps`, `bullets`, `checklist`, `fields`, and `table`.

- **Response `200 OK`**: `{ "handouts": [ ... ] }`
- **Errors**: `503` (`DB_NOT_CONFIGURED`), `500` (`DB_ERROR`).

### `GET /api/parameters`
Queries active effective-dated tax parameters with optional filters.

- **Query Parameters** (all optional):
  - `tax_year`: integer between `2000` and `2100`
  - `jurisdiction`: string (1–32 chars, e.g., `US-FED`)
  - `parameter_key`: string (1–120 chars)
- **Response `200 OK`**: `{ "parameters": [ ... ] }`
- **Errors**: `400` on invalid query parameters, `503` (`DB_NOT_CONFIGURED`), `500` (`DB_ERROR`).

## Public Feedback & Errata Submission

### `POST /api/guides/:slug/helpful`
Atomically increments `helpful_yes` or `helpful_no` on a published guide. Stores no IP address, cookie, or user identifier.

- **Path Parameter**: `slug` (1–160 chars)
- **Request Body**:
  ```json
  { "helpful": true }
  ```
- **Response `200 OK`**:
  ```json
  { "slug": "example-guide", "helpful": { "yes": 12, "no": 1 } }
  ```
- **Errors**: `400` on invalid slug or body, `404` if no published guide matches `slug`, `503` (`DB_NOT_CONFIGURED`).

### `POST /api/errata/reports`
Submits a member-reported IRS publication correction to the moderator queue (`status = 'Reported'`, `show_on_site = false`, `reported_by = 'Member form'`).

- **Request Body**:
  - `publication` (string, required, 2–120 chars)
  - `page` (string, optional, max 40 chars; defaults to `"Not specified"`)
  - `whatIsWrong` (string, required, 5–1500 chars)
  - `primarySourceUrl` (string, optional, max 500 chars; if present, must be a valid `https://` URL)
- **Privacy Check**: Rejects the request with HTTP `400` and `code: "PII_BLOCKED"` if any field contains an SSN, ITIN, EIN, email address, or phone number.
- **Response `201 Created`**:
  ```json
  {
    "id": "report-a1b2c3d4e5f6",
    "status": "Reported",
    "message": "Report saved to the moderator queue for verification. It will appear on the public page only after a moderator checks the IRS source."
  }
  ```

## Moderator Desk Data

### `GET /api/site/moderator`
Returns operational data for the moderator desk (`/admin/`): `publishedGuides`, `drafts`, `guidesNeedingReview` (where `reviewDue` is true or `sourceChangedUrls` is non-empty), all `corrections`, `topicSignals`, `suggestions`, and `syncState`.

- **Response `200 OK`**: JSON payload with `source: "neon"` and `isSample: false`.
- **Errors**: `503` (`DB_NOT_CONFIGURED`), `500` (`DB_ERROR`).
