# Privacy & Security

Free Tax Prep Navigator is built for VITA and TCE volunteers who handle sensitive taxpayer situations. The platform enforces strict boundaries so taxpayer personal data never enters the site, database, or logs.

## Data Never Stored or Displayed

- Roundtable Groups.io message bodies, quoted replies, signatures, and footers are never shown on the site or persisted in the database.
- Volunteer names and email addresses are never displayed on public pages.
- Helpfulness votes (`POST /api/guides/:slug/helpful`) increment only `helpful_yes` or `helpful_no` counters—no IP address, cookie, timestamp, or free text is stored.

## Client-Side and Server-Side PII Blocking

Both the web app (`artifacts/tax-roundtable/src/privacy/find-taxpayer-id-numbers.ts`), the mobile companion app (`artifacts/tax-roundtable-mobile/components/ReportOutdatedModal.tsx` via `@workspace/api-zod/privacy`), and the API server (`artifacts/api-server/src/lib/privacy.ts`) block inputs matching personal detail patterns:

| Pattern Type | Regex (`lib/api-zod/src/privacy.ts`) |
| --- | --- |
| Dashed SSN / ITIN | `\b\d{3}-\d{2}-\d{4}\b` |
| Spaced SSN / ITIN | `\b\d{3}\s\d{2}\s\d{4}\b` |
| EIN | `\b\d{2}-\d{7}\b` |
| Email address | `\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b` (case-insensitive) |
| Phone number | `\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b` |
| Dotted SSN, or any 9 digits in a row | `\b\d{3}\.\d{2}\.\d{4}\b`, `\b\d{9}\b` |
| Street address, PO box or rural route | pattern set in `lib/api-zod/src/privacy.ts` |
| Person name after a cue such as "client" or "my name is" | pattern set in `lib/api-zod/src/privacy.ts` |

The patterns are defined in `lib/api-zod/src/privacy.ts`, which the server re-exports. Names without a cue can be missed.

When `POST /api/errata/reports` detects any match across `publication`, `page`, `whatIsWrong`, or `primarySourceUrl`, it rejects the request with HTTP `400` and error code `PII_BLOCKED`.

## Query-String Log Scrubbing

In `artifacts/api-server/src/app.ts`, `pino-http` configures a custom request serializer that strips query strings (`req.url?.split("?")[0]`) before writing structured HTTP logs. This prevents search queries or filter parameters from being recorded in server logs.

The car check sends its VIN in a `POST` body, never in the web address, so no request log holds it.

## Authentication & External Services

- **Firebase Google Sign-In**: Partner and moderator authentication uses Firebase Auth (`FIREBASE_PROJECT_ID=tax-roundtable-prod`) with Bearer ID tokens verified against Google's JWKS in `artifacts/api-server/src/lib/partner-auth.ts`, then matched against Groups.io (`GROUPS_IO_API_KEY`) and the `moderators` table.
- **Google export script**: Google's sign-in script for Drive/Docs export loads only when someone exports to Google (`loadGoogleSignIn`), not on every page.
- **Assistant embeddings & external rules API**: When configured, Tax Law Assistant questions may generate embeddings via the configured embedding provider (e.g., Gemini embeddings) and query the configured external benefit-and-tax-rules API (`RULES_API_BASE_URL`).

## What Stays on Your Device

- **Web service worker caches**: Static shell assets are cached in `roundtable-static-v2` and public read-only API reference snapshots (`/api/site/shell`, `/api/site/figures`, `/api/site/letters-and-rejects`, `/api/site/training`, `/api/handouts`, `/api/tipped-occupations`, `/api/immigration-statuses`) in `roundtable-data-v1`. Moderator endpoints are never cached.
- **Web local storage**: Keeps the `roundtable.auth.signedIn` marker, optional `color-scheme` display preference, and browser-only checklist preferences (no taxpayer data).
- **Mobile app cache**: `artifacts/tax-roundtable-mobile/` caches public reference snapshots and the optional appearance preference (`roundtable.mobile.themePreference`) on the device via `AsyncStorage`.

## The Public Privacy Page

`/privacy/` describes all of this in plain words. Its text is in `site_pages`. When the code changes what is stored, sent, or logged, change that text in the same pull request.

## Input & URL Validation

- All write endpoints validate request bodies with Zod schemas before touching PostgreSQL.
- Every external citation URL stored in `tax_parameters`, `publications`, `site_links`, and `POST /api/errata/reports` is restricted to `https://` URLs via both application validation and PostgreSQL `CHECK` constraints.
- All SQL queries use parameterized placeholders (`$1`, `$2`, ...) through `pg.Pool`.

## Source Check Downloads

The nightly source check requests only the public addresses the site already cites, over `https`, from a fixed list of hosts. It sends no visitor data. The one personal detail it keeps is which moderator account marked a source as checked.
