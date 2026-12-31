# Automation Jobs

Five jobs run behind the site. None of them publishes anything from list messages—every result waits on the moderator desk (`/admin/`) until a moderator acts.

All jobs share one container image with the website and are invoked by Cloud Scheduler as Cloud Run jobs:

```bash
node dist/jobs/run-job.mjs <job name>
```

| Job name | Schedule | Code (reference implementation) |
| --- | --- | --- |
| `topic-reader` | Every hour (`0 * * * *`) | `src/automation/topic-reader/` |
| `corrections-sync` | Every 15 minutes (`*/15 * * * *`), plus "Sync now" on `/admin/` | `src/corrections/sync-corrections-to-site.ts` |
| `daily-checks` | Daily at 5:00 AM Eastern (`0 5 * * *`, `America/New_York`) | Runs `irs-source-watcher`, then `review-check` |
| `irs-source-watcher` | Part of `daily-checks` | `src/automation/irs-source-watcher/` |
| `review-check` | Part of `daily-checks` | `src/automation/review-check/` |

The "Was this guide helpful?" tally is not a scheduled job; it runs inline when a reader presses Yes or No.

Each job prints one line of counts when it finishes (for example `{"job":"topic-reader","messagesRead":4,...}`). That log line never contains message text.

## 1. Topic reader (`topic-reader`)

Finds out which topics the Roundtable list discusses so moderators know which guides to write next.

For each new Roundtable message in the list mailbox:

1. Reads the message via the Gmail API (`gmail.readonly`) in memory, stripping quoted replies, signatures, and the Groups.io footer.
2. Scrubs personal details: SSNs, ITINs, EINs, dates of birth, phone numbers, email addresses, and bank account numbers are replaced with placeholders such as `[taxpayer id]`.
3. Matches fixed text patterns for tax years, IRS publications and forms (e.g., `Pub 4012`, `Form 8962`), e-file reject codes (e.g., `IND-181-01`), and software names (e.g., TaxSlayer).
4. Requests one of the 8 fixed topic areas and up to 3 fixed sub-tags from Cloudflare Workers AI (`@cf/openai/gpt-oss-120b`, zero data retention). Any value outside the fixed topic/sub-tag vocabulary is discarded; if Workers AI does not respond, a keyword fallback is used.
5. Increments that topic's monthly count in `topic_signals` (`topicSignals`) along with fixed sub-tags and form/publication names. No text, quotes, names, or email addresses are persisted.
6. When a topic passes `GUIDE_SUGGESTION_THRESHOLD` (default `10`), creates an open entry in `guide_suggestions` (`guideSuggestions`). Moderators can request a draft outline on `/admin/`, which sends only the topic name, sub-tags, and form names.
7. Discards the message and saves only the newest processed message timestamp in `sync_state` (`automationState/topicReader`).

**Correction flagging**: When a message reports a likely error in an IRS publication (error terms plus a publication and page, such as "Pub 4012 page C-3 is wrong"), `topic-reader` appends one open row to `Errata_Master` with status `Reported`, `Show on site` set to `No`, and `Reported by` set to `Topic reader`.

**The 8 topic areas**:
`tax-law-and-forms`, `training-cert-and-errata`, `software-and-efile`, `notices-transcripts-and-litc`, `itin-caa-and-immigrant-support`, `virtual-diy-and-scope`, `grants-compliance-and-spec`, and `site-ops-events-and-admin`.

**Scrubber limitation**: Automated scrubbing cannot recognize every personal name in free text. A name inside a message body can reach Workers AI inside scrubbed text; Workers AI (`gpt-oss-120b`) is configured as zero data retention, and the site stores nothing it sends.

## 2. Corrections sync (`corrections-sync`)

Moderators maintain the master corrections list in a Google Sheet tab named `Errata_Master` with row 1 headers in this exact order:

`Correction ID | Publication | Page | Also affects | What is wrong | What to do instead | Related guide | Status | Show on site | Verified on | Primary sources | Reported by | Reported on`

- **Status**: `Reported`, `Source checked`, or `Verified` (plus `Resolved in new edition` in the relational schema).
- **Show on site**: `Yes` or `No`. Verified rows always display; other rows display only when a moderator sets `Yes`.
- **Primary sources**: One source per line formatted as `Label | https://link`.
- **Related guide**: Guide slug (for example `qualifying-relative-gross-income-test`).

The sync copies eligible rows into the site database and removes rows that no longer qualify. If the sheet cannot be read, the site retains the last saved copy and alerts readers with the timestamp of the last successful sync.

## 3. IRS source watcher (`irs-source-watcher`)

Checks every IRS URL cited by a guide plus three baseline volunteer program sources:

- `https://www.irs.gov/pub/irs-pdf/p4012.pdf`
- `https://www.irs.gov/pub/irs-pdf/p4491.pdf`
- `https://www.irs.gov/individuals/quality-and-tax-alerts-for-irs-volunteer-programs`

For each URL, the watcher stores a SHA-256 content fingerprint in `sync_state` (`sourceChecks`), stripping HTML tags, scripts, and extra whitespace on web pages so tracking script updates do not trigger false alerts. When a fingerprint changes, every citing guide adds the URL to `source_changed_urls` and surfaces under "Guides to review" on `/admin/`.

## 4. Review check (`review-check`)

Each published guide carries an annual `next_review_on` date in October (when the IRS releases the new Pub. 4012). When that date passes, the guide is flagged `reviewDue` and listed on `/admin/`. Clicking "Mark reviewed" sets `last_reviewed_on` to today and advances `next_review_on` to the following October.

## 5. Helpfulness tally (inline, not a job)

Pressing Yes or No at the end of a guide calls `POST /api/guides/:slug/helpful` and increments `helpful_yes` or `helpful_no` with no IP address, cookie, timestamp, or free text recorded.
