import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeNeonConnectionString } from "@workspace/db/neon";

describe("normalizeNeonConnectionString", () => {
  it("preserves full certificate verification when a legacy sslmode alias is configured", () => {
    const connectionString =
      "postgresql://localhost:5432/tax_roundtable?sslmode=require&application_name=roundtable";

    const normalized = new URL(normalizeNeonConnectionString(connectionString));

    assert.equal(normalized.searchParams.get("sslmode"), "verify-full");
    assert.equal(normalized.searchParams.get("application_name"), "roundtable");
  });

  it("keeps explicit verify-full and leaves unspecified SSL modes unchanged", () => {
    const strict = new URL(
      normalizeNeonConnectionString("postgresql://localhost/tax_roundtable?sslmode=verify-full"),
    );
    const unspecified = new URL(normalizeNeonConnectionString("postgresql://localhost/tax_roundtable"));

    assert.equal(strict.searchParams.get("sslmode"), "verify-full");
    assert.equal(unspecified.searchParams.has("sslmode"), false);
  });

  it("preserves Cloud SQL Unix socket connection strings without a TCP host", () => {
    const unixSocketUrl =
      "postgresql://roundtable_app:secret@/tax_roundtable?host=/cloudsql/tax-roundtable-prod:us-east1:tax-roundtable-db";
    assert.equal(normalizeNeonConnectionString(unixSocketUrl), unixSocketUrl);
  });
});
