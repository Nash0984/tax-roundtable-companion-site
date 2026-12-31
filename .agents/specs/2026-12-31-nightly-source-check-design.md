# Nightly source check: design

Status: approved.

## Intent

IRS documents change during the filing season. A moderator should learn which cited source changed, and what on the site depends on it, by the next morning. On 2026-12-31 this check was done by hand for 108 figures.

## Goals

- Download every `https` source cited by a tax number, guide or publication correction (136 URLs on 2026-12-31).
- Detect a changed document.
- For a changed document, report which tax numbers no longer appear in its text.
- Show the change, and everything that cites it, on the moderator desk, with a "Mark checked" button.

## Non-goals

- No automatic edits to figures, guides or corrections.
- Nothing new on public pages.
- No email or chat alerts in the first version.

## Anti-goals

- Alerts for page noise (scripts, timestamps), which would teach moderators to ignore the list.
- A source that cannot be downloaded reported as a changed source.
- A failed job that looks like "nothing changed". The desk shows the time of the last completed run.

## Approaches

| Approach | Trade-off |
| --- | --- |
| A. Cloud Run job (chosen) | Reuses the server image and database. Needs Google Cloud setup by the owner. |
| B. GitHub Actions opens issues | No cloud setup. Nothing appears on the desk. |
| C. GitHub runs it, a protected API endpoint records it | Desk updates without a job. Adds a public write address and a shared secret. |

## Current state

- `guides.source_changed_urls` exists. The desk counts those guides as "due for review" but does not show which source changed.
- `sync_state` holds three `irs_url` rows with status `idle`. No code updates them.
- No job runner exists, and the desk has no "Mark reviewed" action.

## Parts

### Database (one migration)

`source_checks`: `url` (primary key), `content_sha256`, `last_checked_at`, `last_status` (`ok`, `unreachable`, `too_large`), `failures_in_a_row`, `changed_at`, `checked_off_at`, `checked_off_by`, `seen_figures` (jsonb), `baseline_absent` (jsonb), `newly_absent` (jsonb). A second one-row record holds the time of the last completed run.

### Job (`artifacts/api-server/src/jobs/source-check.ts`)

Built to `dist/jobs/source-check.mjs`. It uses the existing database pool and never applies database updates.

1. Collect URLs from `tax_parameters.authority_url`, `guides.sources` and `pub_corrections.primary_sources`.
2. Fetch each over `https` from an allow list of government hosts, plus the other hosts already cited. Time limit 90 s, size limit 100 MB, a few at a time. A failed download is tried once more. eCFR sections and Federal Register documents come from their official data services, because their web pages block automated requests.
3. Extract text (HTML main content, or PDF text), normalise whitespace, and fingerprint it.
4. First sight records a baseline and raises nothing. Numbers already absent go in `baseline_absent` (16 of 108 figures were calculated or worded differently).
5. A new fingerprint sets `changed_at`. `newly_absent` lists numbers that were present before and are absent now; it is recomputed each run. Citing guides get the URL in `source_changed_urls`.
6. Three failures in a row list the URL as unreachable.

### Moderator desk

A "Changed sources" panel: URL, date changed, the tax numbers, guides and corrections that cite it, any missing numbers, and "Mark checked". It also shows the last completed run, and warns when that is over 48 hours old. "Mark checked" removes the URL from `source_changed_urls`.

### API

- The moderator payload gains `sourceChecks`.
- `POST /api/admin/source-checks/check-off` with the URL, moderators only.

### Deployment (owner runs)

- Create a Cloud Run job from the service image, running `node dist/jobs/source-check.mjs`, with the database secret, Cloud SQL attached and 2 GiB memory.
- Create a Cloud Scheduler trigger at 06:00 America/New_York.
- Add a step to the Cloud Build trigger that moves the job to each new image. Without it the job keeps running old code.

## Calls left to the builder

- The PDF text library. It must handle Publication 4012 (61 MB) and respect the 24 hour package age rule.
- Whether to reuse `sync_state` for the run time or add a small table.

## Testing

Unit tests for text normalising, number matching and the change rules. A database test for the job against local sample documents, with no network. A route test for the check-off permission.

## Risks

- `www.govinfo.gov` statute links (25) timed out from a test machine. They may show as unreachable.
- A changed calculated figure cannot be detected by number matching. The source still shows as changed.
