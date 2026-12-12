# Free Tax Prep Roundtable companion site

A free reference website for members of the Free Tax Preparation Roundtable, a Groups.io list of about 900 VITA and TCE volunteer tax preparers. Nobody needs to sign in to read it.

The site has four public pages:

- **Home** (`/`): search and the newest guides and corrections.
- **How-to guides** (`/guides/`): short how-to pages written fresh from IRS sources. Each one opens with a short answer, shows its tax year and review dates, defines acronyms, links every rule to its IRS source, prints to a US Letter page, and asks "Was this guide helpful?"
- **Pub corrections** (`/errata/`): corrections to IRS training pubs, such as Pub 4012.
- **Forms & desk aids** (`/files/`): desk aids, checklists, tools and links.

Moderators use the moderator desk (`/admin/`) after Google sign-in.

What the site never does:

- It never shows Roundtable messages.
- It never shows any person's name or email address.
- It never stores message text. Behind the scenes, it only counts which topics the list talks about.
- It blocks searches that look like an SSN, ITIN or EIN, in the browser and on the server.

A gray bar on every page says the site is a volunteer resource, not an official IRS website.

## How it is built

| Part | Tool |
| --- | --- |
| Website | Next.js (App Router, TypeScript), built as a Node server (`output: "standalone"`) |
| Look | U.S. Web Design System (USWDS 3) as the base, plus the approved design |
| Hosting | Google Cloud Run (the website and the jobs share one Docker image) |
| Database | Postgres on Neon (when `DATABASE_URL` is set) or Cloud Firestore |
| Shared files | Cloud Storage (a private bucket) |
| Corrections list | Google Sheets (the `Errata_Master` tab) |
| List messages | Gmail API (read-only) |
| Topic tagging and draft outlines | Cloudflare Workers AI, model `@cf/openai/gpt-oss-120b` |
| Moderator sign-in | Firebase Authentication with Google, plus an allowlist |

Folders:

```
app/                Pages and server routes (Next.js)
src/
  automation/       The scheduled jobs: topic reader, IRS source watcher, review check
  browser/          The two small browser scripts (site behavior, moderator sign-in)
  corrections/      The Errata_Master sheet, member reports and the corrections sync
  guides/           Publishing and reviewing guides
  helpful-tally/    "Was this guide helpful?" counts
  moderators/       Moderator sign-in sessions and checks
  page-parts/       Pieces of pages: header, guide cards, the moderator desk
  privacy/          SSN, ITIN and EIN checks, and the personal details scrubber
  search/           Search and filter rules, shared by the server and the browser
  shared-files/     File uploads, the PII scan and Cloud Storage
  site-content/     Loading content from Firestore or from the sample file
  topic-areas/      The 8 topic areas and their sub-tags
  workers-ai/       Calls to Cloudflare Workers AI
content/            Sample content for the demo copy
styles/             USWDS settings and the site's look
scripts/            Build, demo copy and setup scripts
tests/              Tests that cover more than one folder
docs/automation.md  What each behind-the-scenes job does
```

## Run it on your computer (demo mode)

Demo mode serves the sample content in `content/sample-site-content.json`. It needs no cloud accounts. You need Node.js 24.

```
npm install
npm run dev:demo
```

Then open http://localhost:3000. The moderator desk at `/admin/` shows a read-only sample.

## Make the demo copy for your phone

The demo copy is plain HTML in the `out/` folder. It works from any web address, including a sub-path, and loads nothing from other websites. Its fonts are part of the copy.

```
npm run export:demo
npm run serve:demo
```

`serve:demo` serves it at http://localhost:4173/roundtable-preview/. To view it on a phone, copy `out/` to any static web host or shared folder and open `index.html`. The demo copy saves nothing: "Was this guide helpful?" and "Report a correction" say so when used.

## Test

```
npm run lint
npm run typecheck
npm run export:demo   # makes out/, which the demo copy tests check
npm test
```

The tests cover the privacy checks, the scrubber, search and filters, the sheet layout, member reports, the PII scan, the topic reader (including that no message text is stored), the source watcher, review dates, the Firestore rules, and the demo copy. The demo copy tests also run axe-core accessibility checks on every page. A test browser without layout cannot measure color contrast, so check contrast in a real browser.

**Testing the Firestore rules.** The Firestore emulator needs Java and a separate emulator download, which this setup does not fetch. `tests/firestore-rules.test.ts` checks the rules file's intent instead. To test the rules against the emulator, install the Firebase CLI, run `firebase emulators:start --only firestore`, and use `@firebase/rules-unit-testing`.

## Database: Neon (Postgres) or Firestore

The site stores guides, corrections, counts, shared-file records and the moderator list as documents. `src/storage/` holds them in one Postgres table (`documents`, in `db/migrations/`) on Neon. When `DATABASE_URL` is set, the site and its jobs use Neon. When it is empty, they use Cloud Firestore, as before.

To set up Neon:

1. Create a Neon project (the free plan is enough). Copy the pooled address into `DATABASE_URL` and the direct address into `DATABASE_URL_UNPOOLED`.
2. Create the table: `DATABASE_URL_UNPOOLED=... npm run db:migrate`.
3. Add moderators and upload guides with the same commands as below, with `DATABASE_URL` set in place of `GOOGLE_CLOUD_PROJECT`.

**Hosting outside Google Cloud (Railway or another host).** The server has no built-in Google identity there. Create a service account in your Google Cloud project with the "Firebase Authentication Admin" role, make a JSON key, and put the whole key on one line in `FIREBASE_SERVICE_ACCOUNT_JSON` (a secret). Moderator sign-in uses Google Identity Platform, the paid upgrade of Firebase Authentication, so every app can use the same provider with its own project.

Still on Google when the database is Neon: moderator sign-in (Firebase Authentication), shared-file storage (Cloud Storage), the Errata_Master sheet and the Gmail feed.

## Going live: setup checklist

Do these once, in this order. Commands use `PROJECT` for your Google Cloud project id and `REGION` for a region such as `us-east1`.

1. **Google Cloud project.** Create a project and link a billing account. Turn on the Cloud Run, Cloud Build, Artifact Registry, Firestore, Cloud Storage, Secret Manager, Cloud Scheduler, Identity Toolkit, Gmail and Google Sheets APIs.
2. **Budget alert.** In Billing, add a budget of $1 a month with email alerts at 50%, 90% and 100%. The site is sized for free tiers: Cloud Run, Firestore, Cloud Storage and Cloud Build all have free monthly amounts, and Cloud Scheduler's free tier covers the site's 3 scheduled jobs.
3. **Firestore.** Create a Firestore database in Native mode. Publish the rules: `firebase deploy --only firestore:rules --project PROJECT` (or paste `firestore.rules` into the Firebase console).
4. **Cloud Storage bucket.** Create a private bucket for shared files, with uniform access and public access prevention on. Put its name in `SHARED_FILES_BUCKET`.
5. **Service account.** Create one service account for the site and its jobs. Give it: Cloud Datastore User, Storage Object Admin on the bucket only, Secret Manager Secret Accessor, and Firebase Authentication Admin.
6. **Errata_Master sheet.** Create a Google Sheet with a tab named `Errata_Master` and the headers in `docs/automation.md`. Share it with the service account's email as Editor. Put the sheet id in `CORRECTIONS_SHEET_ID`.
7. **Firebase Authentication.** Add Firebase to the project. Turn on the Google sign-in provider. Add the site's domain to the authorized domains. Copy the web API key and auth domain into `FIREBASE_WEB_API_KEY` and `FIREBASE_AUTH_DOMAIN`.
8. **Moderator allowlist.** Add each moderator's Google account: `GOOGLE_CLOUD_PROJECT=PROJECT npm run moderators:add -- name@example.org`. Only accounts on this list can use `/admin`.
9. **Gmail access for the topic reader.** In Google Auth Platform, create an OAuth client (type "Desktop app") with the `gmail.readonly` scope. Sign in once as the mailbox that receives the Roundtable list and get a refresh token. Store the client secret and refresh token in Secret Manager as `gmail-oauth-client-secret` and `gmail-oauth-refresh-token`.
10. **Cloudflare Workers AI.** In Cloudflare, create an API token with the "Workers AI: Read" and "Workers AI: Edit" permissions. Store it in Secret Manager as `cloudflare-api-token`. Put the account id in `CLOUDFLARE_ACCOUNT_ID`.
11. **Build and deploy the website.** `gcloud run deploy roundtable-site --source . --region REGION --service-account SERVICE_ACCOUNT --allow-unauthenticated --memory 1Gi` with the settings from `.env.example` (leave `SITE_DATA_SOURCE` empty) and `--set-secrets` for the three secrets. A load test reached about 460 MB at 80 visitors at once, so 1 GiB leaves room; the default 512 MiB does not.
12. **Create the jobs.** Create three Cloud Run jobs from the same image, each with command `node` and arguments `dist/jobs/run-job.mjs,<job name>`: `topic-reader`, `corrections-sync` and `daily-checks`.
13. **Cloud Scheduler.** Create three schedules that run the jobs: `topic-reader` every hour (`0 * * * *`), `corrections-sync` every 15 minutes (`*/15 * * * *`), and `daily-checks` every day at 5 AM Eastern (`0 5 * * *`, time zone America/New_York). Each schedule calls the Cloud Run Admin API's `jobs.run` with the service account.
14. **Keep searches out of the logs.** Cloud Run logs each request's address. The site blocks searches that look like an SSN, ITIN or EIN before they are sent, but with JavaScript turned off one could still reach the log. In Cloud Logging, add an exclusion filter for request logs whose address contains `/search/?q=`.
15. **Upload the guides.** `GOOGLE_CLOUD_PROJECT=PROJECT npm run guides:upload -- content/sample-site-content.json`, then press "Sync now" on `/admin` to fill Pub corrections.

## Settings

`.env.example` lists every setting by name. Real values never go in this repository.
