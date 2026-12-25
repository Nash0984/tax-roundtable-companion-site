import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { describe, it } from "node:test";
import express from "express";
import { createSiteContentRouter } from "./site-content";
import type { PartnerAuthDeps } from "../lib/partner-auth";

type QueryResult = { rows: Record<string, unknown>[]; rowCount: number };
type QueryStub = (sql: string, values?: unknown[]) => Promise<QueryResult>;

const sampleDbRow = {
  code: "IND-031-04",
  title: "Prior-year AGI mismatch",
  category: "Prior-Year AGI",
  severity: "very-common",
  summary: "Prior-year AGI does not match IRS records.",
  fix_steps: ["Confirm Form 1040 line 11.", "Enter $0 if taxpayer did not file."],
  taxslayer_path: "E-File -> Prior Year AGI",
  authority_citation: "IRS Pub 4012, Tab K",
  authority_url: "https://www.irs.gov/pub/irs-pdf/p4012.pdf",
  related_forms: ["Form 1040"],
  tax_year: 2026,
  verified_on: "2026-02-01",
  is_active: true,
  updated_at: "2026-02-01T12:00:00.000Z",
};

const validInput = {
  code: "ind-031-04",
  title: "Prior-year AGI mismatch",
  category: "Prior-Year AGI",
  severity: "very-common",
  summary: "Prior-year AGI does not match IRS records.",
  fixSteps: ["Confirm Form 1040 line 11.", "Enter $0 if taxpayer did not file."],
  taxslayerPath: "E-File -> Prior Year AGI",
  authorityCitation: "IRS Pub 4012, Tab K",
  authorityUrl: "https://www.irs.gov/pub/irs-pdf/p4012.pdf",
  relatedForms: ["Form 1040"],
  taxYear: 2026,
  verifiedOn: "2026-02-01",
  isActive: true,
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
    createSiteContentRouter({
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
    getUserId: () => "user-mod-1",
    getVerifiedEmails: async () => ["mod@example.org"],
    lookupModeratorRole: async () => role,
    hasGroupsIoConfig: () => false,
  };
}

describe("admin e-file reject code routes", () => {
  it("requires verified moderator access", async () => {
    await withServer(
      async () => ({ rows: [], rowCount: 0 }),
      { getUserId: () => null },
      async (baseUrl) => {
        const res = await fetch(`${baseUrl}/api/admin/reject-codes`);
        assert.equal(res.status, 401);
      },
    );

    await withServer(
      async () => ({ rows: [], rowCount: 0 }),
      moderatorAuth("member"),
      async (baseUrl) => {
        const res = await fetch(`${baseUrl}/api/admin/reject-codes`);
        assert.equal(res.status, 403);
      },
    );
  });

  it("lists reject codes and tax years for moderators", async () => {
    await withServer(
      async (sql) => {
        if (sql.includes("FROM tax_seasons")) {
          return { rows: [{ tax_year: 2026 }, { tax_year: 2025 }], rowCount: 2 };
        }
        return { rows: [sampleDbRow], rowCount: 1 };
      },
      moderatorAuth("moderator"),
      async (baseUrl) => {
        const res = await fetch(`${baseUrl}/api/admin/reject-codes`);
        assert.equal(res.status, 200);
        const body = (await res.json()) as {
          taxYears: number[];
          rejectCodes: Array<{ code: string; isActive: boolean }>;
        };
        assert.deepEqual(body.taxYears, [2026, 2025]);
        assert.equal(body.rejectCodes.length, 1);
        assert.equal(body.rejectCodes[0]?.code, "IND-031-04");
        assert.equal(body.rejectCodes[0]?.isActive, true);
      },
    );
  });

  it("creates, updates, and deactivates reject codes while blocking PII and duplicates", async () => {
    // The rows below are fixed answers, so what the route sends is checked too.
    const written: { action: string; values: unknown[] }[] = [];
    await withServer(
      async (sql, values = []) => {
        if (/INSERT INTO|UPDATE efile/.test(sql)) written.push({ action: sql.trim().split(/\s/)[0]!, values });
        if (sql.includes("INSERT INTO efile_reject_codes")) {
          return { rows: [sampleDbRow], rowCount: 1 };
        }
        if (sql.includes("SET is_active = false")) {
          return { rows: [{ ...sampleDbRow, is_active: false }], rowCount: 1 };
        }
        if (sql.includes("UPDATE efile_reject_codes")) {
          return { rows: [{ ...sampleDbRow, title: "Updated AGI title" }], rowCount: 1 };
        }
        return { rows: [], rowCount: 0 };
      },
      moderatorAuth("moderator"),
      async (baseUrl) => {
        const createRes = await fetch(`${baseUrl}/api/admin/reject-codes`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(validInput),
        });
        assert.equal(createRes.status, 201);
        const created = (await createRes.json()) as { code: string };
        assert.equal(created.code, "IND-031-04");
        assert.deepEqual(written, [
          {
            action: "INSERT",
            values: [
              "IND-031-04",
              validInput.title,
              validInput.category,
              validInput.severity,
              validInput.summary,
              validInput.fixSteps,
              validInput.taxslayerPath,
              validInput.authorityCitation,
              validInput.authorityUrl,
              validInput.relatedForms,
              validInput.taxYear,
              validInput.verifiedOn,
              validInput.isActive,
            ],
          },
        ]);

        const piiRes = await fetch(`${baseUrl}/api/admin/reject-codes`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...validInput, summary: "Taxpayer SSN 123-45-6789 failed" }),
        });
        assert.equal(piiRes.status, 400);
        const piiBody = (await piiRes.json()) as { code: string };
        assert.equal(piiBody.code, "PII_BLOCKED");
        assert.equal(written.length, 1, "a blocked report must not be written");

        const patchRes = await fetch(`${baseUrl}/api/admin/reject-codes/IND-031-04`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...validInput, title: "Updated AGI title" }),
        });
        assert.equal(patchRes.status, 200);
        const patched = (await patchRes.json()) as { title: string };
        assert.equal(patched.title, "Updated AGI title");
        assert.ok(written[1]?.values.includes("Updated AGI title"));

        const deactRes = await fetch(`${baseUrl}/api/admin/reject-codes/IND-031-04/deactivate`, {
          method: "POST",
        });
        assert.equal(deactRes.status, 200);
        const deact = (await deactRes.json()) as { isActive: boolean };
        assert.equal(deact.isActive, false);
        assert.deepEqual(written[2]?.values, ["IND-031-04"]);
      },
    );

    await withServer(
      async () => {
        const err = new Error("duplicate") as Error & { code?: string };
        err.code = "23505";
        throw err;
      },
      moderatorAuth("moderator"),
      async (baseUrl) => {
        const dupRes = await fetch(`${baseUrl}/api/admin/reject-codes`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(validInput),
        });
        assert.equal(dupRes.status, 409);
      },
    );
  });
});
