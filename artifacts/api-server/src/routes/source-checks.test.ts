import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { describe, it } from "node:test";
import express from "express";
import { createSiteContentRouter } from "./site-content";
import type { PartnerAuthDeps } from "../lib/partner-auth";

const AT = "2026-12-30T11:00:00.000Z";
const URL_ = "https://www.irs.gov/pub/irs-pdf/p501.pdf";

function auth(role: "moderator" | "member" | null): PartnerAuthDeps {
  return {
    getUserId: () => (role ? "user-1" : null),
    getVerifiedEmails: async () => ["mod@example.org"],
    lookupModeratorRole: async () => role,
    hasGroupsIoConfig: () => false,
  };
}

async function checkOff(
  role: "moderator" | "member" | null,
  body: unknown,
  found = true,
) {
  const statements: { sql: string; values?: unknown[] }[] = [];
  const query = async (sql: string, values?: unknown[]) => {
    statements.push({ sql, values });
    const hit = sql.includes("UPDATE source_checks") && found;
    return { rows: hit ? [{ newer: false }] : [], rowCount: hit ? 1 : 0 };
  };
  const app = express();
  app.use(express.json());
  app.use("/api", createSiteContentRouter({ getPool: () => ({ query }) as never, authDeps: auth(role) }));
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const res = await fetch(
      `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/admin/source-checks/check-off`,
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) },
    );
    const text = await res.text();
    return { status: res.status, code: text ? JSON.parse(text).code : "", statements };
  } finally {
    server.close();
  }
}

describe("check off a changed source", () => {
  it("is for verified moderators only", async () => {
    assert.equal((await checkOff(null, { url: URL_ })).status, 401);
    const member = await checkOff("member", { url: URL_ });
    assert.equal(member.status, 403);
    assert.equal(member.code, "MODERATOR_REQUIRED");
    assert.ok(!member.statements.some((s) => s.sql.includes("UPDATE")));
  });

  it("answers 404 for a source that is not listed", async () => {
    const res = await checkOff("moderator", { url: URL_, changedAt: AT }, false);
    assert.equal(res.status, 404);
    assert.equal(res.code, "SOURCE_NOT_FOUND");
  });

  it("needs the change the moderator saw", async () => {
    const res = await checkOff("moderator", { url: URL_ });
    assert.equal(res.status, 400);
    assert.equal(res.code, "INVALID_CHECK_OFF");
  });

  it("records who checked it and clears the guides", async () => {
    const res = await checkOff("moderator", { url: URL_, changedAt: AT });
    assert.equal(res.status, 204);
    const source = res.statements.find((s) => s.sql.includes("UPDATE source_checks"));
    assert.deepEqual(source?.values, [URL_, "user-1", AT]);
    const guides = res.statements.find((s) => s.sql.includes("UPDATE guides"));
    assert.match(guides!.sql, /array_remove/);
    assert.deepEqual(guides?.values, [URL_]);
  });
});
