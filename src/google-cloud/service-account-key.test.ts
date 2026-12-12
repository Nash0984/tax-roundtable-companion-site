import { describe, expect, it } from "vitest";
import { readServiceAccountKey } from "./service-account-key";

const SECRET_TEXT = "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n";
const key = { type: "service_account", project_id: "roundtable-site", client_email: "site@roundtable-site.iam.gserviceaccount.com", private_key: SECRET_TEXT };

describe("readServiceAccountKey", () => {
  it("returns the three fields from a service account key", () => {
    expect(readServiceAccountKey(JSON.stringify(key))).toEqual({
      projectId: "roundtable-site",
      clientEmail: "site@roundtable-site.iam.gserviceaccount.com",
      privateKey: SECRET_TEXT,
    });
  });

  it("returns nothing when the setting is empty, so the host's own Google identity is used", () => {
    expect(readServiceAccountKey(undefined)).toBeUndefined();
    expect(readServiceAccountKey("   ")).toBeUndefined();
  });

  it("names the missing fields without repeating the key", () => {
    const incomplete = JSON.stringify({ project_id: "roundtable-site", private_key: SECRET_TEXT });
    expect(() => readServiceAccountKey(incomplete)).toThrow("missing: client_email");
    expect(() => readServiceAccountKey(incomplete)).not.toThrow(/BEGIN PRIVATE KEY/);
  });

  it("rejects text that is not a JSON object, without repeating it", () => {
    const attempt = () => readServiceAccountKey(`not json ${SECRET_TEXT}`);
    expect(attempt).toThrow("not a JSON service account key");
    expect(attempt).not.toThrow(/BEGIN PRIVATE KEY/);
    expect(() => readServiceAccountKey("[1]")).toThrow("not a JSON service account key");
  });
});
