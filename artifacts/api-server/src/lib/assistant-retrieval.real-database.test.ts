import assert from "node:assert/strict";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { closeNeonPool, getNeonPool } from "@workspace/db/neon";
import { applyDbUpdates } from "@workspace/db/updates";
import { retrieveGroundedEvidence } from "./assistant-retrieval";

const adminUrl = process.env.DB_UPDATES_TEST_URL;
if (process.env.CI && !adminUrl) {
  throw new Error("DB_UPDATES_TEST_URL must be set in CI, or these tests would be skipped unseen.");
}

const dbDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../lib/db");
const databaseName = `retrieval_test_${process.pid}`;

describe(
  "assistant evidence from a real database",
  { skip: !adminUrl && "DB_UPDATES_TEST_URL not set" },
  () => {
    const saved = { ...process.env };

    async function asAdmin(sql: string) {
      await closeNeonPool();
      process.env.DATABASE_URL = adminUrl;
      await getNeonPool().query(sql);
      await closeNeonPool();
    }

    before(async () => {
      await asAdmin(`CREATE DATABASE ${databaseName}`);
      const url = new URL(adminUrl!);
      url.pathname = `/${databaseName}`;
      process.env.DATABASE_URL = url.toString();
      const client = await getNeonPool().connect();
      try {
        await applyDbUpdates(client, { dir: dbDir });
      } finally {
        client.release();
      }
    });

    after(async () => {
      await asAdmin(`DROP DATABASE IF EXISTS ${databaseName} WITH (FORCE)`);
      process.env = saved;
    });

    it("fills every figure placeholder before a reader sees it", async () => {
      const { evidence } = await retrieveGroundedEvidence(
        "qualifying relative gross income limit Pub 4012 credit deduction form return",
        undefined,
        2000,
      );
      assert.ok(evidence.some((item) => item.kind === "correction"));
      assert.deepEqual(
        evidence.filter((item) => `${item.title} ${item.section} ${item.text}`.includes("{{")).map((item) => item.id),
        [],
      );
    });
  },
);
