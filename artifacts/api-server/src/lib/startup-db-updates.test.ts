import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { updateDatabaseOnStartup } from "./startup-db-updates";

const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
});

// Port 1 has no PostgreSQL, so a connection attempt is refused at once.
const UNREACHABLE = "postgresql://nobody@127.0.0.1:1/none";

describe("database updates on startup", () => {
  it("does nothing unless APPLY_DB_UPDATES is true", async () => {
    delete process.env.APPLY_DB_UPDATES;
    process.env.DATABASE_URL = UNREACHABLE;
    assert.equal(await updateDatabaseOnStartup("/nowhere"), "off");
  });

  it("lets the server start and answer 503 when the database is unreachable", async () => {
    process.env.APPLY_DB_UPDATES = "true";
    process.env.DATABASE_URL = UNREACHABLE;
    assert.equal(await updateDatabaseOnStartup("/nowhere"), "unreachable");
  });

  it("lets the server start when no database is configured", async () => {
    process.env.APPLY_DB_UPDATES = "true";
    delete process.env.DATABASE_URL;
    delete process.env.NEON_DATABASE_URL;
    assert.equal(await updateDatabaseOnStartup("/nowhere"), "unconfigured");
  });
});
