# Automation: what runs behind the site

Five jobs run behind the site. None of them publishes anything from list messages. Every result waits on the moderator desk (`/admin`) until a moderator acts.

All jobs live in one Docker image with the website. Cloud Scheduler starts them as Cloud Run jobs:

```
node dist/jobs/run-job.mjs <job name>
```

| Job name | Schedule | Code |
| --- | --- | --- |
| `topic-reader` | Every hour | `src/automation/topic-reader/` |
| `corrections-sync` | Every 15 minutes, and "Sync now" on `/admin` | `src/corrections/sync-corrections-to-site.ts` |
| `daily-checks` | Every day at 5 AM Eastern | runs `irs-source-watcher`, then `review-check` |
| `irs-source-watcher` | Part of `daily-checks` | `src/automation/irs-source-watcher/` |
| `review-check` | Part of `daily-checks` | `src/automation/review-check/` |

The "Was this guide helpful?" tally is not a job. It runs when a reader presses Yes or No.

Each job prints one line of counts when it ends, such as `{"job":"topic-reader","messagesRead":4,...}`. The line never holds message text.

## 1. Topic reader (`topic-reader`)

The topic reader finds out what the list talks about, so moderators know which guides to write next.

For each new Roundtable message in the list mailbox:

1. It reads the message through the Gmail API, as text in memory. It drops quoted replies, signatures and the Groups.io footer.
2. It scrubs personal details: SSNs, ITINs, EINs, dates of birth, phone numbers, email addresses and bank numbers become placeholders such as `[taxpayer id]`.
3. It runs fixed text patterns that find tax years, IRS publications and forms (such as `Pub 4012` and `Form 8962`), e-file reject codes (such as `IND-181-01`) and software names (such as TaxSlayer).
4. It asks Cloudflare Workers AI (model `@cf/openai/gpt-oss-120b`) for one of the 8 topic areas and up to 3 sub-tags. The answer must use a topic id and that topic's fixed sub-tag list. Anything else is thrown away, so no message words can be stored as a tag. If Workers AI does not answer, a keyword guess is used.
5. It adds one to that topic's count for the month in `topicSignals`. The record holds counts, the fixed sub-tags and the names of forms and publications. It holds no text, quotes, names or email addresses.
6. When a topic passes the monthly threshold (`GUIDE_SUGGESTION_THRESHOLD`, 10 by default), it adds one guide idea to `guideSuggestions`. Moderators see it on `/admin` and can ask Workers AI for a draft outline. The outline request sends only the topic name, sub-tags and form names.
7. It lets the message go. The only thing it keeps between runs is the time of the newest message it counted, in `automationState/topicReader`.

**Correction flagging.** When a message seems to report an error in an IRS publication (error words plus a publication and page, such as "Pub 4012 page C-3 is wrong"), the topic reader adds a row to the `Errata_Master` sheet. The row has the publication and page only, status "Reported", "Show on site" set to No, and "Reported by" set to "Topic reader". It adds one open row per publication and page, however many messages mention it.

The 8 topic areas are listed in `src/topic-areas/topic-areas.ts`: `tax-law-and-forms`, `training-cert-and-errata`, `software-and-efile`, `notices-transcripts-and-litc`, `itin-caa-and-immigrant-support`, `virtual-diy-and-scope`, `grants-compliance-and-spec` and `site-ops-events-and-admin`.

**What a person's name can still do.** The scrubber cannot recognize every name in free text. A name written in a message body can reach Workers AI inside the scrubbed text. Workers AI does not keep request data (Cloudflare lists gpt-oss-120b as zero data retention), and the site stores nothing it sends.

## 2. Corrections sync (`corrections-sync`)

Moderators keep the corrections list in a Google Sheet tab named `Errata_Master`. Row 1 holds these headers, in this order:

`Correction ID | Publication | Page | Also affects | What is wrong | What to do instead | Related guide | Status | Show on site | Verified on | Primary sources | Reported by | Reported on`

- **Status** is Reported, Source checked or Verified.
- **Show on site** is Yes or No. Verified rows always show. Other rows show only when a moderator sets Yes.
- **Primary sources** holds one source per line, written as `Label | https://link`.
- **Related guide** is a guide's address name, such as `qualifying-relative-gross-income-test`.

The sync copies the rows that belong on the site into the `errata` collection and removes rows that no longer belong. It runs every 15 minutes and from "Sync now" on `/admin`. When the rows for the site have not changed since the last sync, it writes only its time stamp. The public pages reuse what they read for up to 15 minutes, so a synced change shows within about 30 minutes; a moderator action on `/admin` usually shows on the next page view. The "Mark source checked" and "Mark verified" buttons on `/admin` write the status into the sheet, then sync.

If the sheet cannot be read, the site keeps the last saved copy. The Pub corrections page then says the list may be out of date and gives the time of the saved copy.

Members can also send a correction from the Pub corrections page. That adds a hidden "Reported" row from "Member form". The form asks for no name or email, and refuses text that looks like an SSN, ITIN, EIN, email address or phone number.

## 3. IRS source watcher (`irs-source-watcher`)

The watcher checks each IRS page that a guide cites, plus these three pages:

- https://www.irs.gov/pub/irs-pdf/p4012.pdf
- https://www.irs.gov/pub/irs-pdf/p4491.pdf
- https://www.irs.gov/individuals/quality-and-tax-alerts-for-irs-volunteer-programs

For each page it stores a content fingerprint (a SHA-256 hash) in `sourceChecks`. For web pages, it removes tags, scripts and spacing first, so a changed tracking script does not count as a change. When a fingerprint changes, every guide that cites that page gets the address added to its `sourceChangedUrls`. The guide then shows readers a notice, and `/admin` lists it under "Guides to review".

## 4. Review check (`review-check`)

Each published guide has a next review date in October, when the IRS releases the new Pub 4012. When that date arrives, the job marks the guide `reviewDue`. The guide shows a notice, and `/admin` lists it. "Mark reviewed" on `/admin` sets the review date to today and the next review to the following October.

## 5. Was this guide helpful? (not a job)

Each guide ends with Yes and No buttons. A press adds one to the guide's `helpful.yes` or `helpful.no` count. Nothing else is stored: no IP address, no cookie, no time stamp and no free text. `/admin` shows the counts.

## Where each record lives

On Neon, each collection name below is a value in the `collection` column of the `documents` table. Nothing reaches Neon from a browser: the site's server and jobs hold the only connection, and they return public records only on public pages. `firestore.rules` applies to Firestore only.

| Collection | Who can read it | What it holds |
| --- | --- | --- |
| `guides` | Everyone when published; drafts are admin-only | Guide text, sources, review dates, Yes/No counts |
| `errata` | Everyone | Corrections chosen for the site |
| `files` | Everyone when published and PII-scanned | Shared files and links |
| `siteStatus` | Everyone | When the corrections list last synced |
| `topicSignals` | Moderators | Monthly counts per topic |
| `guideSuggestions` | Moderators | Guide ideas and draft outlines |
| `sourceChecks` | Moderators | IRS page fingerprints |
| `automationState` | Moderators | The topic reader's last counted time |
| `members` | Moderators | The moderator allowlist |

`firestore.rules` enforces these limits for anyone who reaches Firestore from a browser. No browser can write to any collection. The website and jobs write through the Firebase Admin SDK on the server.
