import assert from "node:assert/strict";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { closeNeonPool, getNeonPool } from "@workspace/db/neon";
import { applyDbUpdates } from "@workspace/db/updates";
import { fetchSource, runSourceCheck, type Fetched } from "./source-check";
import { checkOffSource, listSourceChecks } from "./source-check-list";
import { isAllowedSourceUrl } from "./source-check-rules";

const adminUrl = process.env.DB_UPDATES_TEST_URL;
if (process.env.CI && !adminUrl) {
  throw new Error("DB_UPDATES_TEST_URL must be set in CI, or these tests would be skipped unseen.");
}

const dbDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../lib/db");
const databaseName = `source_check_test_${process.pid}`;
const KEY = "qualifying_relative_gross_income_limit";

describe(
  "source check on a real database",
  { skip: !adminUrl && "DB_UPDATES_TEST_URL not set" },
  () => {
    const saved = { ...process.env };
    let source: string;
    let allNumbers: string;

    async function asAdmin(sql: string) {
      await closeNeonPool();
      process.env.DATABASE_URL = adminUrl;
      await getNeonPool().query(sql);
      await closeNeonPool();
    }

    const fake = (sourceText: string) => async (url: string): Promise<Fetched> => ({
      body: new TextEncoder().encode(url === source ? sourceText : "unchanged"),
      contentType: "text/plain",
    });
    const run = (sourceText: string, day: number) =>
      runSourceCheck(getNeonPool(), {
        fetch: fake(sourceText),
        now: () => new Date(Date.UTC(2026, 0, day)),
      });

    before(async () => {
      await asAdmin(`CREATE DATABASE ${databaseName}`);
      const url = new URL(adminUrl!);
      url.pathname = `/${databaseName}`;
      process.env.DATABASE_URL = url.toString();
      const client = await getNeonPool().connect();
      try {
        await applyDbUpdates(client, { dir: dbDir });
        const { rows } = await client.query(
          "SELECT authority_url FROM tax_parameters WHERE parameter_key = $1 AND value_text = '$5,300' AND status = 'active'",
          [KEY],
        );
        source = rows[0].authority_url;
        const values = await client.query(
          "SELECT value_text FROM tax_parameters WHERE authority_url = $1",
          [source],
        );
        allNumbers = values.rows.map((row) => row.value_text).join(" ");
        await client.query(
          `UPDATE guides SET sources = sources || jsonb_build_array(jsonb_build_object('url', $1::text))
           WHERE slug = (SELECT slug FROM guides WHERE status = 'published' ORDER BY slug LIMIT 1)`,
          [source],
        );
      } finally {
        client.release();
      }
    });

    after(async () => {
      await asAdmin(`DROP DATABASE IF EXISTS ${databaseName} WITH (FORCE)`);
      process.env = saved;
    });

    it("records a baseline, then reports the change and the missing number", async () => {
      const first = await run(allNumbers, 1);
      assert.ok(first.checked > 100);
      assert.equal(first.changed, 0);

      const second = await run(allNumbers.replaceAll("$5,300", "$9,999"), 2);
      assert.equal(second.changed, 1);
      const { rows } = await getNeonPool().query(
        "SELECT newly_absent, changed_at FROM source_checks WHERE url = $1",
        [source],
      );
      assert.ok(rows[0].newly_absent.includes(`${KEY}:5,300`));
      assert.ok(rows[0].changed_at);
      const guides = await getNeonPool().query(
        "SELECT source_changed_urls FROM guides WHERE status = 'published' AND sources @> jsonb_build_array(jsonb_build_object('url', $1::text))",
        [source],
      );
      assert.ok(guides.rows.length > 0);
      assert.ok(guides.rows.every((guide) => guide.source_changed_urls.includes(source)));
      const runs = await getNeonPool().query("SELECT changed FROM source_check_runs");
      assert.deepEqual(runs.rows, [{ changed: 1 }]);
    });

    it("lists the change on the desk until a moderator checks it off", async () => {
      const listed = await listSourceChecks(getNeonPool());
      assert.ok(listed.lastRunAt);
      assert.equal(listed.items.length, 1);
      const [item] = listed.items;
      assert.equal(item.url, source);
      assert.equal(item.status, "changed");
      assert.ok(item.changedAt);
      assert.ok(item.figures.length > 0);
      assert.ok(item.guides.length > 0);
      assert.ok(item.missingNumbers.some((missing) => missing.endsWith(": 5,300")));

      assert.equal(await checkOffSource(getNeonPool(), "https://www.irs.gov/nowhere", "mod", item.changedAt!), false);
      // A click on a page older than the latest change leaves that change listed.
      assert.equal(await checkOffSource(getNeonPool(), source, "mod", "2025-01-01T00:00:00.000Z"), true);
      const [still] = (await listSourceChecks(getNeonPool())).items;
      assert.equal(still.changedAt, item.changedAt);
      assert.ok(still.missingNumbers.length > 0);
      const flagged = await getNeonPool().query("SELECT 1 FROM guides WHERE source_changed_urls @> ARRAY[$1]", [source]);
      assert.ok(flagged.rowCount! > 0);

      assert.equal(await checkOffSource(getNeonPool(), source, "mod", item.changedAt!), true);
      assert.deepEqual((await listSourceChecks(getNeonPool())).items, []);
      const guides = await getNeonPool().query(
        "SELECT 1 FROM guides WHERE source_changed_urls @> ARRAY[$1]",
        [source],
      );
      assert.equal(guides.rowCount, 0);
    });

    it("is allowed to download every source the site cites", async () => {
      const { rows } = await getNeonPool().query("SELECT url FROM source_checks");
      assert.deepEqual(rows.map((row) => row.url).filter((url) => !isAllowedSourceUrl(url)), []);
    });

    // govinfo's statute links serve the 2024 edition, which is older than Pub. L. 119-21.
    it("does not send a figure from the 2025 law to the older statute text", async () => {
      const { rows } = await getNeonPool().query(`
        SELECT DISTINCT parameter_key FROM tax_parameters
        WHERE status = 'active' AND (
          authority_url ~ 'uscode/26/(151|163|164|199A|224|225)$'
          OR (authority_url ~ 'uscode/26/(165|24)$' AND tax_year >= 2026)
          OR authority_url ~ 'uscode/26/23$'
          OR (authority_citation LIKE '%170(p)%' AND tax_year >= 2026 AND authority_url LIKE '%/uscode/%'))`);
      assert.deepEqual(rows, []);
      const corrections = await getNeonPool().query(
        "SELECT id FROM pub_corrections WHERE primary_sources::text LIKE '%uscode/26/165\"%'",
      );
      assert.deepEqual(corrections.rows, []);
    });

    it("drops a source that nothing cites", async () => {
      await getNeonPool().query("INSERT INTO source_checks(url) VALUES ('https://www.irs.gov/gone.pdf')");
      await run(allNumbers, 3);
      const { rows } = await getNeonPool().query(
        "SELECT 1 FROM source_checks WHERE url = 'https://www.irs.gov/gone.pdf'",
      );
      assert.equal(rows.length, 0);
    });

    it("clears the flag on guides that no longer cite a source", async () => {
      const gone = "https://www.irs.gov/replaced.pdf";
      await getNeonPool().query(
        "UPDATE guides SET source_changed_urls = ARRAY[$1] WHERE slug = (SELECT min(slug) FROM guides)",
        [gone],
      );
      await run(allNumbers, 3);
      const { rowCount } = await getNeonPool().query("SELECT 1 FROM guides WHERE source_changed_urls @> ARRAY[$1]", [gone]);
      assert.equal(rowCount, 0);
    });

    it("does not count a night when most downloads failed as a finished run", async () => {
      const before = (await listSourceChecks(getNeonPool())).lastRunAt;
      await runSourceCheck(getNeonPool(), {
        fetch: async () => ({ failure: "unreachable" }),
        now: () => new Date(Date.UTC(2026, 0, 9)),
      });
      assert.equal((await listSourceChecks(getNeonPool())).lastRunAt, before);
    });

    it("leaves an overlapping run alone", async () => {
      const holder = await getNeonPool().connect();
      try {
        await holder.query("SELECT pg_advisory_lock(hashtext('source-check'))");
        assert.equal((await run(allNumbers, 4)).skipped, true);
      } finally {
        await holder.query("SELECT pg_advisory_unlock(hashtext('source-check'))");
        holder.release();
      }
    });
  },
);

describe("downloading a source", () => {
  const realFetch = global.fetch;
  let requested: string[];
  const stub = (answer: (url: string, call: number) => Response) => {
    requested = [];
    global.fetch = (async (input: string | URL) => {
      requested.push(String(input));
      return answer(String(input), requested.length);
    }) as typeof fetch;
  };
  after(() => {
    global.fetch = realFetch;
  });

  it("does not follow a redirect to http or to another host", async () => {
    for (const location of ["http://www.irs.gov/a", "https://unblock.federalregister.gov/"]) {
      stub(() => new Response(null, { status: 302, headers: { location } }));
      assert.deepEqual(await fetchSource("https://www.irs.gov/a", 0), { failure: "unreachable" });
      assert.ok(!requested.includes(location));
    }
  });

  it("refuses an error page that answers 200", async () => {
    stub((url) =>
      url.endsWith("/error")
        ? new Response("<p>Sorry</p>")
        : new Response(null, { status: 302, headers: { location: "https://www.govinfo.gov/error" } }),
    );
    assert.deepEqual(await fetchSource("https://www.govinfo.gov/content/pkg/x.htm", 0), { failure: "unreachable" });
    stub(() => new Response("<p>Down for maintenance</p>"));
    assert.deepEqual(await fetchSource("https://www.irs.gov/pub/irs-drop/rp-25-32.pdf", 0), { failure: "unreachable" });
  });

  it("stops at 100 MB", async () => {
    stub(() => new Response("x", { headers: { "content-length": String(101 * 1024 * 1024) } }));
    assert.deepEqual(await fetchSource("https://www.irs.gov/a", 0), { failure: "too_large" });
    assert.equal(requested.length, 1);
  });

  it("tries a failed download once more", async () => {
    stub((_, call) => new Response("ok", { status: call === 1 ? 400 : 200 }));
    const fetched = await fetchSource("https://www.irs.gov/a", 0);
    assert.ok("body" in fetched);
    assert.equal(requested.length, 2);
  });

  it("asks the eCFR data service for a section", async () => {
    stub((url) =>
      url.endsWith("titles.json")
        ? Response.json({ titles: [{ number: 26, up_to_date_as_of: "2026-12-28" }] })
        : new Response("<P>text</P>", { headers: { "content-type": "text/xml" } }),
    );
    await fetchSource("https://www.ecfr.gov/current/title-26/section-301.7216-2", 0);
    assert.equal(
      requested[1],
      "https://www.ecfr.gov/api/versioner/v1/full/2026-12-28/title-26.xml?part=301&section=301.7216-2",
    );
  });
});
