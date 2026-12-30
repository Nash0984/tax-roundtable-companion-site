import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { describe, it } from "node:test";
import express from "express";
import { createSiteSettingsRouter } from "./site-content";
import type { PartnerAuthDeps } from "../lib/partner-auth";

type QueryResult = { rows: Record<string, unknown>[]; rowCount: number };
type QueryStub = (sql: string, values?: unknown[]) => Promise<QueryResult>;

const validSettings = {
  site_title: "Free Tax Prep Navigator",
  site_tagline: "A volunteer guide",
  peer_bar_text: "Independent volunteer resource.",
  footer_disclaimer: "Not an official IRS website.",
  groups_io_url: "https://taxroundtable.groups.io/g/main",
  groups_io_label: "Ask other volunteers",
  jawn_branding_enabled: "false",
};

async function withServer(
  query: QueryStub,
  authDeps: PartnerAuthDeps,
  run: (baseUrl: string) => Promise<void>,
) {
  const app = express();
  app.use(express.json());
  app.use(
    "/api",
    createSiteSettingsRouter({
      getPool: () => ({ query }) as never,
      authDeps,
    }),
  );
  const server = http.createServer(app);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    await run(baseUrl);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
}

function moderatorAuth(role: "moderator" | "member" | null): PartnerAuthDeps {
  return {
    getUserId: () => "user-1",
    getVerifiedEmails: async () => ["moderator@example.org"],
    lookupModeratorRole: async () => role,
    hasGroupsIoConfig: () => false,
  };
}

describe("site settings routes", () => {
  it("requires an authenticated, verified moderator to read settings", async () => {
    await withServer(
      async () => ({ rows: [], rowCount: 0 }),
      { getUserId: () => null },
      async (baseUrl) => {
        const response = await fetch(`${baseUrl}/api/site/settings`);
        assert.equal(response.status, 401);
        const body = (await response.json()) as { code: string };
        assert.equal(body.code, "UNAUTHORIZED");
      },
    );

    await withServer(
      async () => ({ rows: [], rowCount: 0 }),
      moderatorAuth("member"),
      async (baseUrl) => {
        const response = await fetch(`${baseUrl}/api/site/settings`);
        assert.equal(response.status, 403);
        const body = (await response.json()) as { code: string };
        assert.equal(body.code, "MODERATOR_REQUIRED");
      },
    );
  });

  it("returns only the seven authoritative settings to a moderator", async () => {
    let queriedKeys: unknown[] = [];
    await withServer(
      async (sql, values) => {
        assert.match(sql, /WHERE setting_key = ANY\(\$1::text\[\]\)/);
        queriedKeys = values?.[0] as unknown[];
        return {
          rows: Object.entries(validSettings).map(([setting_key, value_text]) => ({
            setting_key,
            value_text,
          })),
          rowCount: Object.keys(validSettings).length,
        };
      },
      moderatorAuth("moderator"),
      async (baseUrl) => {
        const response = await fetch(`${baseUrl}/api/site/settings`);
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), validSettings);
        assert.deepEqual(queriedKeys, Object.keys(validSettings));
      },
    );
  });

  it("updates all authoritative values and returns the saved settings", async () => {
    let queryValues: unknown[] | undefined;
    await withServer(
      async (sql, values) => {
        assert.match(sql, /ON CONFLICT \(setting_key\) DO UPDATE/);
        queryValues = values;
        const keys = values?.[0] as string[];
        const settings = values?.[1] as string[];
        return {
          rows: keys.map((setting_key, index) => ({
            setting_key,
            value_text: settings[index],
          })),
          rowCount: keys.length,
        };
      },
      moderatorAuth("moderator"),
      async (baseUrl) => {
        const updated = {
          ...validSettings,
          site_title: "Updated Navigator",
          site_tagline: "",
          groups_io_label: "",
          jawn_branding_enabled: "true",
        };
        const response = await fetch(`${baseUrl}/api/site/settings`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(updated),
        });
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), updated);
        assert.deepEqual(queryValues?.[0], Object.keys(validSettings));
        assert.deepEqual(queryValues?.[1], Object.values(updated));
      },
    );
  });

  it("rejects empty required text, insecure URLs, and unrecognized keys without writing", async () => {
    let writes = 0;
    await withServer(
      async () => {
        writes += 1;
        return { rows: [], rowCount: 0 };
      },
      moderatorAuth("moderator"),
      async (baseUrl) => {
        const invalidBodies = [
          ...(["site_title", "peer_bar_text", "footer_disclaimer"] as const)
            .map((key) => ({ ...validSettings, [key]: "   " })),
          { ...validSettings, groups_io_url: "" },
          { ...validSettings, groups_io_url: "http://taxroundtable.groups.io/g/main" },
          { ...validSettings, groups_io_url: "https://user:password@taxroundtable.groups.io/g/main" },
          { ...validSettings, unexpected: "not a supported setting" },
        ];
        for (const invalid of invalidBodies) {
          const response = await fetch(`${baseUrl}/api/site/settings`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(invalid),
          });
          assert.equal(response.status, 400);
          const body = (await response.json()) as { code: string };
          assert.equal(body.code, "INVALID_SITE_SETTINGS");
        }
      },
    );
    assert.equal(writes, 0);
  });
});
