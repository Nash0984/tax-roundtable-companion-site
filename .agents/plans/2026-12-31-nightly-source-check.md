# Nightly Source Check Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Detect changed IRS and other cited sources each night and list them on the moderator desk.

**Architecture:** A Cloud Run job in the API server package fetches every cited URL, fingerprints its text and records changes in two new tables. The moderator payload and desk read those tables. Pure rules (URL safety, text, numbers, change state) sit in one module apart from fetching and SQL.

**Tech Stack:** TypeScript, `pg`, `unpdf` (PDF text), Express 5, React, `node:test`, PostgreSQL 16.

**Spec:** `.agents/specs/2026-12-31-nightly-source-check-design.md`

## Global Constraints

- Node `>=26 <27`, `pnpm@10.26.1`; keep `minimumReleaseAge: 1440`.
- Append the new SQL file to `lib/db/src/update-list.ts`; never edit a file that has run; new tables only.
- The job never applies database updates and never edits figures, guide text or corrections. Its one content write is `guides.source_changed_urls`.
- Fetch `https` only. Time limit 90 s, size limit 100 MB.
- A failed download is tried once more after 5 s.
- eCFR sections and Federal Register documents are read from their official data services. Their web pages answer automated requests with a block page on `unblock.federalregister.gov`, which the allowed hosts reject.
- Three failures in a row list a URL as `unreachable`. An unreachable URL is never reported as changed.
- Nothing new on public pages. No email or chat alerts.
- The desk warns when the last completed run is over 48 hours old.

## Review Focus

- A government host answers `200` with an error or maintenance page: it shows as changed, and the missing list clears when the real page returns.
- A redirect leaves the allowed hosts or drops to `http`: the fetch stops and counts as a failure.
- Two runs overlap: the second exits without writing (advisory lock).
- A source is no longer cited by anything: its row is deleted and leaves the desk.
- A source changes twice before anyone checks it off: a number still missing stays listed; one that returns drops off.

---

### Task 1: Tables and pure rules

**Files:**
- Create: `lib/db/migrations/0021-source-checks.sql`
- Modify: `lib/db/src/update-list.ts`
- Create: `artifacts/api-server/src/lib/source-check-rules.ts`
- Test: `artifacts/api-server/src/lib/source-check-rules.test.ts`

**Interfaces:**
- Produces:
  - `source_checks(url text PK, content_sha256 text '', last_checked_at timestamptz, last_status text 'ok' CHECK in ('ok','unreachable','too_large'), failures_in_a_row int 0, changed_at timestamptz, checked_off_at timestamptz, checked_off_by text '', seen_figures jsonb '[]', baseline_absent jsonb '[]', newly_absent jsonb '[]')`
  - `source_check_runs(id int PK CHECK (id = 1), completed_at timestamptz NOT NULL, checked int, changed int, unreachable int)`
  - `ALLOWED_HOSTS: readonly string[]` = `www.irs.gov`, `apps.irs.gov`, `www.govinfo.gov`, `www.ecfr.gov`, `www.congress.gov`, `www.courtlistener.com`, `www.ready.gov`, `vpic.nhtsa.dot.gov`, `linklearncertification.com`, `www.federalregister.gov`, `www.dhs.gov`, `www.ice.gov`
  - `dataService(url: string): { kind: "ecfr"; title: number; part: string; section: string } | { kind: "document"; url: string } | null`. An eCFR `/current/title-26/section-301.7216-2` becomes the `ecfr` form. A Federal Register `/documents/y/m/d/{number}/...` becomes `https://www.federalregister.gov/api/v1/documents/{number}.json` with the fields `document_number`, `title`, `abstract`, `dates`, `effective_on`, `correction_of`, `corrections`.
  - `isAllowedSourceUrl(url: string): boolean`
  - `normalizeSourceText(raw: string, kind: "html" | "text"): string` (drops `script`, `style`, `nav`, `header`, `footer`; prefers `<main>`; collapses whitespace)
  - `figureNumbers(valueText: string): string[]`
  - `absentNumbers(text: string, numbers: string[]): string[]` (whole-number match: `5,300` is not found inside `15,300`)
  - `type Figure = { key: string; numbers: string[] }`; absent entries are `"<key>:<number>"`
  - `nextState(prev: SourceRow | null, seen: { sha256: string; present: string[]; absent: string[] } | { failure: "unreachable" | "too_large" }, now: Date): SourceRow`
  - Rule: a `"<key>:<number>"` entry first seen now joins `seen_figures`, and `baseline_absent` when absent. `newly_absent` is recomputed every run as `absent` minus `baseline_absent`.

- [ ] **Step 1: Write the failing tests**

```ts
assert.equal(isAllowedSourceUrl("https://www.irs.gov/a.pdf"), true);
assert.equal(isAllowedSourceUrl("http://www.irs.gov/a.pdf"), false);
assert.equal(isAllowedSourceUrl("https://169.254.169.254/"), false);
assert.equal(isAllowedSourceUrl("https://www.irs.gov.evil.example/"), false);
assert.deepEqual(figureNumbers("$80,000 to $90,000"), ["80,000", "90,000"]);
assert.deepEqual(figureNumbers("No cap"), []);
assert.deepEqual(absentNumbers("limit is $15,300.", ["5,300"]), ["5,300"]);
assert.deepEqual(absentNumbers("limit is $5,300.", ["5,300"]), []);
assert.equal(
  normalizeSourceText("<nav>x</nav><main> A  <script>1</script>B </main>", "html"),
  "A B",
);
// first sight: baseline, nothing raised
const first = nextState(null, { sha256: "a", present: ["k:2"], absent: ["k:1"] }, t0);
assert.equal(first.changed_at, null);
assert.deepEqual(first.baseline_absent, ["k:1"]);
assert.deepEqual(first.newly_absent, []);
// change: only a number that was present before counts as missing
const second = nextState(first, { sha256: "b", present: [], absent: ["k:1", "k:2"] }, t1);
assert.deepEqual(second.newly_absent, ["k:2"]);
assert.equal(second.changed_at, t1);
// a number that comes back (a maintenance page, then the real page) is no longer missing
const third = nextState(second, { sha256: "c", present: ["k:2"], absent: ["k:1"] }, t2);
assert.deepEqual(third.newly_absent, []);
assert.equal(third.changed_at, t2);
// a figure added later, already absent, joins the baseline without an alert
const fourth = nextState(third, { sha256: "d", present: ["k:2"], absent: ["k:1", "n:9"] }, t2);
assert.deepEqual(fourth.newly_absent, []);
assert.ok(fourth.baseline_absent.includes("n:9"));
// failures keep the fingerprint and change nothing until the third
const failed = nextState(first, { failure: "unreachable" }, t1);
assert.equal(failed.content_sha256, "a");
assert.equal(failed.last_status, "ok");
assert.equal(nextState(nextState(failed, { failure: "unreachable" }, t1), { failure: "unreachable" }, t2).last_status, "unreachable");
```

- [ ] **Step 2: Run `pnpm --filter @workspace/api-server run test`; expect FAIL, module not found**
- [ ] **Step 3: Write the SQL, list it, and implement the module**
- [ ] **Step 4: Run `pnpm --filter @workspace/api-server run test` and `pnpm --filter @workspace/db run test` with `DB_UPDATES_TEST_URL`; expect PASS**
- [ ] **Step 5: Commit** `feat(api): add source check tables and rules`

### Task 2: The job

**Files:**
- Create: `artifacts/api-server/src/lib/source-check.ts`, `artifacts/api-server/src/jobs/source-check.ts`
- Modify: `artifacts/api-server/build.mjs` (second entry point; output `dist/jobs/source-check.mjs`), `artifacts/api-server/package.json` (`unpdf`)
- Test: `artifacts/api-server/src/lib/source-check.real-database.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `type Fetched = { body: Uint8Array; contentType: string } | { failure: "unreachable" | "too_large" }`
  - `fetchSource(url: string, pauseMs = 5000): Promise<Fetched>` (manual redirects, each hop through `isAllowedSourceUrl`; one retry of `unreachable`; eCFR reads `https://www.ecfr.gov/api/versioner/v1/titles.json` for `up_to_date_as_of`, then `/api/versioner/v1/full/{date}/title-{n}.xml?part=&section=`)
  - `extractText(body: Uint8Array, contentType: string): Promise<string>`
  - `runSourceCheck(pool: Pool, deps?: { fetch: typeof fetchSource; now: () => Date }): Promise<{ checked: number; changed: number; unreachable: number; skipped?: boolean }>`

- [ ] **Step 1: Write the failing database test** (same database setup as `public-routes.real-database.test.ts`; a fake `fetch` returns text per URL)

```ts
const run1 = await runSourceCheck(pool, { fetch: fake(v1), now: () => t0 });
assert.equal(run1.changed, 0);                       // baseline
const run2 = await runSourceCheck(pool, { fetch: fake(v2), now: () => t1 }); // Rev. Proc. drops "5,300"
assert.equal(run2.changed, 1);
assert.deepEqual(row(RP).newly_absent, ["qualifying_relative_gross_income_limit:5,300"]);
assert.ok((await guidesCiting(RP)).every((g) => g.source_changed_urls.includes(RP)));
// uncited rows are removed
await pool.query("INSERT INTO source_checks(url) VALUES ('https://www.irs.gov/gone.pdf')");
await runSourceCheck(pool, { fetch: fake(v2), now: () => t2 });
assert.equal(await count("url = 'https://www.irs.gov/gone.pdf'"), 0);
// overlap
await holder.query("SELECT pg_advisory_lock(hashtext('source-check'))");
assert.equal((await runSourceCheck(pool, { fetch: fake(v2), now: () => t2 })).skipped, true);
```

Also test `fetchSource` against a stubbed `global.fetch`: a redirect to `http://` or another host returns `{ failure: "unreachable" }`; a body over 100 MB returns `{ failure: "too_large" }`; a download that fails once and then works returns the body; an eCFR section is requested from the data service.

- [ ] **Step 2: Run the test; expect FAIL, module not found**
- [ ] **Step 3: Implement.** Cited URLs come from `tax_parameters.authority_url` (status `active`), `guides.sources[].url` (published) and `pub_corrections.primary_sources[].url`. Fetch four at a time. `jobs/source-check.ts` calls `runSourceCheck(getNeonPool())`, prints one JSON count line, closes the pool, exits 1 on a thrown error.
- [ ] **Step 4: Run the tests; then `pnpm --filter @workspace/api-server run build` and confirm `dist/jobs/source-check.mjs` exists**
- [ ] **Step 5: Run the built `dist/jobs/source-check.mjs` (not the TypeScript source) once against a local database with real downloads, which proves the PDF library survives bundling; record the counts, peak memory and any unreachable hosts in the PR**
- [ ] **Step 6: Commit** `feat(api): add the nightly source check job`

### Task 3: Moderator API

**Files:**
- Modify: `artifacts/api-server/src/routes/site-content/admin-routes.ts`, `lib/api-spec/openapi.yaml` (then `pnpm --filter @workspace/api-spec run codegen`)
- Test: `artifacts/api-server/src/routes/source-checks.test.ts`

**Interfaces:**
- Produces:
  - `GET /api/site/moderator` gains `sourceChecks: { lastRunAt: string | null; items: { url: string; status: "changed" | "unreachable" | "too_large"; changedAt: string | null; figures: string[]; guides: string[]; corrections: string[]; missingNumbers: string[] }[] }`
  - `POST /api/admin/source-checks/check-off` body `{ url: string }`: `204`; `401`; `403 MODERATOR_REQUIRED`; `404 SOURCE_NOT_FOUND`

An item is listed when `last_status <> 'ok'`, or `changed_at` is later than `checked_off_at`.

- [ ] **Step 1: Write failing route tests** (auth stubbed as in `reject-codes.test.ts`): anonymous `401`; non-moderator `403`; unknown url `404`; success `204` sets `checked_off_at` and `checked_off_by`, clears `newly_absent`, and removes the url from every `guides.source_changed_urls`.
- [ ] **Step 2: Run; expect FAIL with `404` route not found**
- [ ] **Step 3: Implement the query and route; call `invalidateBootstrapCache()` after check-off**
- [ ] **Step 4: Run tests and codegen; expect PASS and no unrelated diff**
- [ ] **Step 5: Commit** `feat(api): list changed sources and check them off`

### Task 4: Desk panel

**Files:**
- Create: `artifacts/tax-roundtable/src/pages/admin/changed-sources-panel.tsx`, `artifacts/tax-roundtable/src/pages/admin/changed-sources.ts`
- Modify: `artifacts/tax-roundtable/src/pages/admin-pages.tsx`, `artifacts/tax-roundtable/src/lib/site-data.tsx`, `artifacts/tax-roundtable/src/site-content/site-content-types.ts`
- Test: `artifacts/tax-roundtable/src/pages/admin/changed-sources.test.ts`

**Interfaces:**
- Consumes: Task 3 payload and route.
- Produces: `runWarning(lastRunAt: string | null, now: Date): string | null`; `<ChangedSourcesPanel sourceChecks={...} canModerate={boolean} />`

Copy: heading `Changed sources`; button `Mark checked`; empty `No sources have changed since they were last checked.`; warnings `The source check has not run yet.` and `The source check has not finished since {date}.`

- [ ] **Step 1: Write failing tests**

```ts
assert.equal(runWarning(null, now), "The source check has not run yet.");
assert.equal(runWarning(hoursAgo(47), now), null);
assert.match(runWarning(hoursAgo(49), now)!, /^The source check has not finished since /);
```

- [ ] **Step 2: Run `pnpm --filter @workspace/tax-roundtable run test`; expect FAIL**
- [ ] **Step 3: Implement the helper and panel** (follow `HomeTaskOrderManager` for the mutation and error state)
- [ ] **Step 4: Run tests, typecheck and web build; expect PASS**
- [ ] **Step 5: Commit** `feat(web): show changed sources on the moderator desk`

### Task 5: Deployment steps and docs

**Files:**
- Modify: `docs/operations/deployment-and-runbook.md`, `docs/operations/README.md`, `docs/platform/privacy-and-security.md`

- [ ] **Step 1: Add the owner's commands**

```bash
IMAGE=$(gcloud run services describe tax-roundtable --project tax-roundtable-prod --region us-east1 --format='value(spec.template.spec.containers[0].image)')
gcloud run jobs create source-check --project tax-roundtable-prod --region us-east1 \
  --image "$IMAGE" --command node --args dist/jobs/source-check.mjs \
  --set-secrets DATABASE_URL=database-url:latest \
  --set-cloudsql-instances tax-roundtable-prod:us-east1:tax-roundtable-db \
  --memory 2Gi --task-timeout 1800 --max-retries 1
gcloud scheduler jobs create http source-check-nightly --project tax-roundtable-prod --location us-east1 \
  --schedule '0 6 * * *' --time-zone America/New_York --http-method POST \
  --uri https://run.googleapis.com/v2/projects/tax-roundtable-prod/locations/us-east1/jobs/source-check:run \
  --oauth-service-account-email 388959868944-compute@developer.gserviceaccount.com
```

and the Cloud Build step after the service update: `gcloud run jobs update source-check --region us-east1 --image <new image>`.

- [ ] **Step 2: Replace "No scheduled jobs run today" with a sentence naming this job, once the owner has created it**
- [ ] **Step 3: Run `./scripts/verify.sh`; expect `verification passed`**
- [ ] **Step 4: Commit** `docs: add source check setup`
