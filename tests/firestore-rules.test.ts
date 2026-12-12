import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { COLLECTIONS } from "@/google-cloud/firestore-database";

// The Firestore emulator needs Java plus a separate emulator download, which this
// project's test setup does not fetch. These tests check the rules file's intent instead:
// every collection has a rule, nothing can be written from a browser, and each public
// read has the condition the plan requires. See README.md, "Testing the Firestore rules".

const rules = readFileSync(path.join(process.cwd(), "firestore.rules"), "utf8");

function ruleBlock(collection: string): string {
  const start = rules.indexOf(`match /${collection}/{`);
  if (start < 0) return "";
  const end = rules.indexOf("}\n", rules.indexOf("allow write", start));
  return rules.slice(start, end);
}

describe("firestore.rules", () => {
  it("has a rule for every collection the app uses", () => {
    for (const collection of Object.values(COLLECTIONS)) expect(ruleBlock(collection), collection).not.toBe("");
  });

  it("never lets a browser write", () => {
    const writeRules = [...rules.matchAll(/allow ([a-z, ]*write[a-z, ]*): if ([^;]+);/g)];
    expect(writeRules.length).toBeGreaterThanOrEqual(Object.values(COLLECTIONS).length);
    for (const [, , condition] of writeRules) expect(condition.trim()).toBe("false");
    expect(rules).not.toMatch(/allow (create|update|delete)/);
  });

  it("shows only published guides, chosen corrections and published, PII-clear files", () => {
    expect(ruleBlock("guides")).toContain('allow read: if resource.data.status == "published" || isModerator();');
    expect(ruleBlock("errata")).toContain("allow read: if resource.data.showOnSite == true || isModerator();");
    expect(ruleBlock("files")).toContain("resource.data.published == true");
    expect(ruleBlock("files")).toContain('resource.data.piiScan == "clear"');
  });

  it("keeps counts, guide ideas, source checks, job state and the allowlist admin-only", () => {
    for (const collection of ["topicSignals", "guideSuggestions", "sourceChecks", "automationState", "members"]) {
      expect(ruleBlock(collection), collection).toContain("allow read: if isModerator();");
    }
  });

  it("checks moderators against the allowlist with a verified email", () => {
    expect(rules).toContain("request.auth.token.email_verified == true");
    expect(rules).toContain("exists(/databases/$(database)/documents/members/$(request.auth.token.email.lower()))");
    expect(rules).toContain(".data.active == true");
  });

  it("closes everything else", () => {
    expect(rules).toContain("match /{everythingElse=**} {\n      allow read, write: if false;");
  });
});
