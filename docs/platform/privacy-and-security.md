# Privacy & Security

Free Tax Prep Roundtable is built for VITA and TCE volunteers who handle sensitive taxpayer situations. The platform enforces strict boundaries so taxpayer personal data never enters the site, database, or logs.

## Data Never Stored or Displayed

- Roundtable Groups.io message bodies, quoted replies, signatures, and footers are never shown on the site or persisted in the database.
- Volunteer names and email addresses are never displayed on public pages.
- Helpfulness votes (`POST /api/guides/:slug/helpful`) increment only `helpful_yes` or `helpful_no` counters—no IP address, cookie, timestamp, or free text is stored.

## Client-Side and Server-Side PII Blocking

Both the browser (`artifacts/tax-roundtable/src/privacy/find-taxpayer-id-numbers.ts`) and the API server (`artifacts/api-server/src/lib/privacy.ts`) block inputs matching personal detail patterns:

| Pattern Type | Server Regex (`artifacts/api-server/src/lib/privacy.ts`) |
| --- | --- |
| Dashed SSN / ITIN | `\b\d{3}-\d{2}-\d{4}\b` |
| Spaced SSN / ITIN | `\b\d{3}\s\d{2}\s\d{4}\b` |
| EIN | `\b\d{2}-\d{7}\b` |
| Email address | `\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b` (case-insensitive) |
| Phone number | `\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b` |

When `POST /api/errata/reports` detects any match across `publication`, `page`, `whatIsWrong`, or `primarySourceUrl`, it rejects the request with HTTP `400` and error code `PII_BLOCKED`.

## Query-String Log Scrubbing

In `artifacts/api-server/src/app.ts`, `pino-http` configures a custom request serializer that strips query strings (`req.url?.split("?")[0]`) before writing structured HTTP logs. This prevents search queries or filter parameters from being recorded in server logs.

The car check sends its VIN in a `POST` body, never in the web address, so no request log holds it.

## Google sign-in

Google's sign-in script loads only when someone exports to Google (`loadGoogleSignIn`), not on every page.

## The public privacy page

`/privacy/` describes all of this in plain words. Its text is in `site_pages`. When the code changes what is stored, sent or logged, change that text in the same pull request.

## Input & URL Validation

- All write endpoints validate request bodies with Zod schemas before touching PostgreSQL.
- Every external citation URL stored in `tax_parameters`, `publications`, `site_links`, and `POST /api/errata/reports` is restricted to `https://` URLs via both application validation and PostgreSQL `CHECK` constraints.
- All SQL queries use parameterized placeholders (`$1`, `$2`, ...) through `pg.Pool`.
