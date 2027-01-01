import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { closeNeonPool, getNeonPool } from "@workspace/db/neon";
import { applyDbUpdates } from "@workspace/db/updates";
import app from "../app";

// The other route tests answer queries with made-up rows, so they pass even when
// the SQL is wrong. These build the real database and read it through the real app.
const adminUrl = process.env.DB_UPDATES_TEST_URL;
if (process.env.CI && !adminUrl) {
  throw new Error("DB_UPDATES_TEST_URL must be set in CI, or these tests would be skipped unseen.");
}

const dbDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../lib/db");
const databaseName = `routes_test_${process.pid}`;

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe(
  "public routes on a real database",
  { skip: !adminUrl && "DB_UPDATES_TEST_URL not set" },
  () => {
    let server: Server | undefined;
    let baseUrl: string;
    const saved = { ...process.env };

    async function asAdmin(sql: string) {
      await closeNeonPool();
      process.env.DATABASE_URL = adminUrl;
      await getNeonPool().query(sql);
      await closeNeonPool();
    }

    async function getText(route: string) {
      const res = await fetch(`${baseUrl}${route}`);
      assert.equal(res.status, 200, route);
      return res.text();
    }
    const getJson = async (route: string) => JSON.parse(await getText(route)) as Json;

    before(async () => {
      await asAdmin(`CREATE DATABASE ${databaseName}`);
      const url = new URL(adminUrl!);
      url.pathname = `/${databaseName}`;
      process.env.DATABASE_URL = url.toString();
      const client = await getNeonPool().connect();
      try {
        await applyDbUpdates(client, { dir: dbDir });
        // One hidden row in each table, to prove that visitors never see it.
        await client.query("UPDATE guides SET status = 'draft' WHERE slug = 'marketplace-form-1095a-and-form-8962'");
        await client.query("UPDATE pub_corrections SET show_on_site = false WHERE id = 'correction-pub-4012-p-b-25'");
        await client.query("UPDATE efile_reject_codes SET is_active = false WHERE code = 'R0000-500-01'");
        await client.query("UPDATE irs_letters SET is_active = false WHERE id = 'new-itin-cp565'");
        await client.query("UPDATE immigration_statuses SET is_active = false WHERE id = 'amerasian'");
        await client.query("UPDATE handouts SET is_active = false WHERE id = 'check-your-w-2'");
        await client.query("UPDATE irs_calendar_milestones SET is_active = false WHERE id = 'ty2026-vita-hotline-opens'");
        await client.query("UPDATE tax_parameters SET status = 'superseded' WHERE parameter_key = 'credit_for_other_dependents_max'");
      } finally {
        client.release();
      }
      const started = await new Promise<Server>((resolve) => {
        const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
      });
      server = started;
      baseUrl = `http://127.0.0.1:${(started.address() as AddressInfo).port}`;
    });

    after(async () => {
      if (server) await new Promise((resolve) => server!.close(resolve));
      await asAdmin(`DROP DATABASE IF EXISTS ${databaseName} WITH (FORCE)`);
      process.env = saved;
    });

    it("serves every part of the page content, and no hidden row", async () => {
      const body = await getJson("/api/site/bootstrap");
      assert.equal(body.activeTaxYear, 2026);
      for (const part of ["guides", "corrections", "parameters", "files", "links", "prompts", "rejectCodes", "letters", "searchSynonyms", "topics"]) {
        assert.ok(body[part].length > 0, `${part} is empty`);
      }
      assert.ok(!body.guides.some((g: Json) => g.slug === "marketplace-form-1095a-and-form-8962"));
      assert.ok(!body.corrections.some((c: Json) => c.id === "correction-pub-4012-p-b-25"));
      assert.ok(!body.rejectCodes.some((r: Json) => r.code === "R0000-500-01"));
      assert.ok(!body.parameters.some((p: Json) => p.parameterKey === "credit_for_other_dependents_max"));
      assert.equal(body.settings.site_title, "Free Tax Prep Navigator");
    });

    it("links the Puerto Rico certification guide from training", async () => {
      const { trainingTracks } = await getJson("/api/site/training");
      const track = trainingTracks.find((item: Json) => item.id === "puerto-rico");
      assert.equal(track.guideHref, "/guides/puerto-rico-certification/");
      const { guides } = await getJson("/api/site/bootstrap");
      const guide = guides.find((item: Json) => item.slug === "puerto-rico-certification");
      const [steps] = guide.sections[0].blocks;
      const at = (text: string) => steps.items.findIndex((item: string) => item.includes(text));
      assert.ok(at("Basic or Advanced") < at("Level I,"));
      assert.ok(at("Level I,") < at("Level II,"));
    });

    it("serves training steps, roles and tracks", async () => {
      const body = await getJson("/api/site/training");
      assert.equal(body.trainingReady, true);
      const preparer = body.trainingRoles.find((role: Json) => role.id === "preparer");
      assert.ok(preparer.steps.length > 0);
      assert.ok(body.trainingTracks.length > 0);
    });

    it("lists active reject codes, and narrows them by text and category", async () => {
      const all = await getJson("/api/reject-codes");
      const codes = all.rejectCodes.map((r: Json) => r.code);
      assert.ok(codes.includes("IND-031-04"));
      assert.ok(!codes.includes("R0000-500-01"));
      const byText = await getJson("/api/reject-codes?q=1095-A");
      assert.deepEqual(byText.rejectCodes.map((r: Json) => r.code), ["F8962-070", "F8962-001-01"]);
      const byCategory = await getJson(`/api/reject-codes?category=${encodeURIComponent("Prior-Year AGI")}`);
      assert.deepEqual(byCategory.rejectCodes.map((r: Json) => r.code), ["IND-031-04", "IND-032-04"]);
    });

    it("explains each letter once, with steps and an official source", async () => {
      const { letters, prompts } = await getJson("/api/site/bootstrap");
      const codes = letters.flatMap((l: Json) => l.codes);
      assert.equal(new Set(codes).size, codes.length, "a letter number is listed twice");
      for (const code of ["CP75", "5071C", "CP2000", "CP12", "CP14"]) assert.ok(codes.includes(code), code);
      assert.ok(!codes.includes("CP565"));
      for (const letter of letters) {
        assert.ok(letter.steps.length > 0 && letter.deadline, letter.id);
        for (const source of letter.sources) {
          assert.match(source.url, /^https:\/\/(www\.irs\.gov|www\.govinfo\.gov|www\.taxpayeradvocate\.irs\.gov)\//, letter.id);
        }
      }
      assert.ok(!prompts.some((p: Json) => p.href === "/reject-codes/"));
    });

    it("serves the privacy and accessibility pages", async () => {
      const { pages } = await getJson("/api/pages");
      assert.deepEqual(pages.map((page: Json) => page.id), ["privacy", "accessibility"]);
      for (const page of pages) assert.ok(page.sections.length > 3 && page.updatedOn, page.id);
    });

    it("lists each immigration status with one answer and its law", async () => {
      const { statuses } = await getJson("/api/immigration-statuses");
      assert.equal(statuses[0].id, "citizen-or-national");
      assert.equal(statuses.length, 23);
      assert.ok(!statuses.some((s: Json) => s.id === "amerasian"));
      const answers = Object.fromEntries(statuses.map((s: Json) => [s.id, s.refundedPart]));
      assert.equal(answers["refugee"], "yes");
      assert.equal(answers["parole-one-year-or-more"], "yes");
      assert.equal(answers["abuse-survivor-self-petitioner"], "conditions");
      assert.equal(answers["convention-against-torture"], "unsettled");
      for (const id of ["daca", "asylum-pending", "temporary-protected-status", "u-visa", "temporary-visa"]) {
        assert.equal(answers[id], "no", id);
      }
      const settings = (await getJson("/api/site/bootstrap")).settings;
      // Three facts that change on different days, each with its own date.
      for (const [part, start] of [["rule", "Final"], ["form", "Draft"], ["lawsuit", "No court has paused the rule"]]) {
        assert.match(settings[`credits_check_${part}_status`], new RegExp(`^${start}, as of `), part);
      }
    });

    it("lists active handouts and tax figures only", async () => {
      const handouts = await getJson("/api/handouts");
      const ids = handouts.handouts.map((h: Json) => h.id);
      assert.ok(ids.includes("you-owe-now-what"));
      assert.ok(!ids.includes("check-your-w-2"));
      const single = await getJson("/api/parameters?tax_year=2026&parameter_key=standard_deduction_single_mfs");
      assert.deepEqual(single.parameters.map((p: Json) => p.valueText), ["$16,100"]);
      const retired = await getJson("/api/parameters?parameter_key=credit_for_other_dependents_max");
      assert.deepEqual(retired.parameters, []);
    });

    it("groups every tax number under a topic, with a source and a value for each year", async () => {
      const { parameters } = await getJson("/api/site/bootstrap");
      for (const item of parameters) {
        assert.notEqual(item.topic, "Other numbers", item.parameterKey);
        assert.match(item.authorityUrl, /^https:\/\//, item.parameterKey);
        assert.ok(item.valueText, item.parameterKey);
      }
    });

    it("keeps each filing threshold equal to the standard deduction plus the age amount", async () => {
      const { parameters } = await getJson("/api/site/bootstrap");
      const checks: [threshold: string, deduction: string, ageAmount: string, people: number][] = [
        ["single_under_65", "single_mfs", "unmarried", 0],
        ["single_65", "single_mfs", "unmarried", 1],
        ["hoh_65", "hoh", "unmarried", 1],
        ["mfj_one_65", "mfj_qss", "married", 1],
        ["mfj_both_65", "mfj_qss", "married", 2],
        ["qss_65", "mfj_qss", "married", 1],
      ];
      for (const year of [2025, 2026]) {
        const value = (key: string): number =>
          parameters.find((p: Json) => p.parameterKey === key && p.taxYear === year)?.valueNumeric;
        for (const [threshold, deduction, ageAmount, people] of checks) {
          assert.equal(
            value(`filing_threshold_${threshold}`),
            value(`standard_deduction_${deduction}`) + people * value(`additional_standard_deduction_${ageAmount}`),
            `${threshold} ${year}`,
          );
        }
      }
    });

    it("serves the calendar with the site locator link", async () => {
      const body = await getJson("/api/calendar");
      assert.deepEqual(body.taxSeasons.map((s: Json) => s.taxYear), [2026], "only the current filing season shows");
      const season = body.taxSeasons[0];
      const ids = season.milestones.map((m: Json) => m.id);
      assert.ok(ids.includes("ty2026-federal-filing-deadline"));
      assert.ok(!ids.includes("ty2026-vita-hotline-opens"));
      assert.match(body.locatorUrl, /^https:\/\/freetaxassistance\.for\.irs\.gov\//);
    });

    it("finds each kind of record by search, and no hidden row", async () => {
      const slugs = async (q: string) =>
        (await getJson(`/api/search?q=${encodeURIComponent(q)}`)).guides.map((g: Json) => g.slug);
      assert.ok((await slugs("educator")).includes("educator-expenses-early-childhood-educators"));
      assert.ok(!(await slugs("SLCSP")).includes("marketplace-form-1095a-and-form-8962"));
      const rejects = await getJson("/api/search?q=IND-031");
      assert.deepEqual(rejects.rejectCodes.map((r: Json) => r.code), ["IND-031-04"]);
      assert.deepEqual((await getJson("/api/search?q=R0000-500")).rejectCodes, []);
      const figures = await getJson(`/api/search?q=${encodeURIComponent("head of household")}`);
      assert.ok(figures.parameters.some((p: Json) => p.valueText === "$24,150"));
      assert.ok((await getJson("/api/search?q=C-3")).corrections.length > 0);
    });

    it("keeps a correction hidden while its cited source does not support it", async () => {
      const body = await getJson("/api/site/bootstrap");
      const ids = body.corrections.map((item: Json) => item.id);
      for (const id of [
        "correction-2026-pub-4189-update",
        "correction-2026-foreign-student-pre-obbba",
        "correction-2026-military-cert-training",
      ]) {
        assert.ok(!ids.includes(id), id);
      }
    });

    it("shows corrections with their figures filled in", async () => {
      const list = await getJson("/api/errata");
      const c3 = list.items.find((item: Json) => item.id === "correction-pub-4012-p-c-3");
      assert.match(c3.whatIsWrong, /\$5,300.*\$5,200/);
      assert.ok(!list.items.some((item: Json) => item.id === "correction-pub-4012-p-b-25"));
      assert.match(await getText("/api/errata/feed.xml"), /\$5,300/);
    });

    it("gives each duplicate-claim reject its own meaning", async () => {
      const { rejectCodes } = await getJson("/api/reject-codes");
      const title = (code: string) => rejectCodes.find((r: Json) => r.code === code)?.title;
      assert.match(title("IND-507-01"), /^Dependent already claimed/);
      assert.match(title("IND-516-01"), /^Filer is claimed as a dependent/);
      assert.match(title("IND-517-02"), /^Dependent filed their own return/);
      assert.match(title("R0000-902-01"), /^Return already accepted/);
      assert.match(title("SH-F1040-520-01"), /^Schedule H employer number/);
      for (const code of rejectCodes) assert.match(code.authorityUrl, /^https:\/\//, code.code);
    });

    it("gives no answer to a certification test question", async () => {
      const bodies = await Promise.all(["/api/site/bootstrap", "/api/errata", "/api/errata/feed.xml"].map(getText));
      for (const body of bodies) {
        assert.doesNotMatch(body, /Q#\d+ = |select option [A-D]\b|b\. French|scoring key|answer key/i);
      }
    });

    it("never sends an unfilled placeholder to a visitor", async () => {
      const routes = [
        "/api/site/bootstrap",
        "/api/site/training",
        "/api/errata",
        "/api/errata/feed.xml",
        "/api/handouts",
        "/api/immigration-statuses",
        "/api/pages",
        "/api/calendar",
        "/api/reject-codes",
        "/api/search?q=limit",
        "/api/search?q=2026",
      ];
      const bodies = await Promise.all(routes.map(getText));
      routes.forEach((route, i) => assert.ok(!bodies[i]!.includes("{{"), `${route} has {{`));
    });
  },
);
