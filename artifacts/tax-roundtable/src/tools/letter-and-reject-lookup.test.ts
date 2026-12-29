import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { IrsLetterRecord, RejectCodeRecord } from "@/lib/site-data";
import { findLettersAndRejects, lookupEntries } from "./letter-and-reject-lookup";

const letter = (id: string, codes: string[], keywords: string[], replyNeeded = true): IrsLetterRecord => ({
  id, codes, keywords, replyNeeded, title: `About ${id}`, summary: "", deadline: "", steps: ["Read it"], papers: [],
  siteNote: "", sources: [{ label: "IRS", url: "https://www.irs.gov/" }], verifiedOn: "2026-12-25",
});
const reject = (code: string, title: string): RejectCodeRecord => ({
  code, title, category: "Dependent", severity: "common", summary: "", fixSteps: ["Fix it"], taxslayerPath: "",
  authorityCitation: "IRS", authorityUrl: "https://www.irs.gov/", relatedForms: [], taxYear: 2026, verifiedOn: "2026-12-25",
});
const entries = lookupEntries(
  [
    letter("audit", ["CP75", "CP75A"], ["proof", "eitc"]),
    letter("denied", ["CP79"], ["8862"], false),
    letter("ban", ["CP79A", "CP79B"], ["8862"], false),
    letter("identity", ["CP5071", "5071C"], ["refund on hold"]),
  ],
  [reject("IND-507-01", "Dependent already claimed"), reject("IND-517-02", "Dependent filed a return")],
);
const find = (query: string) => findLettersAndRejects(entries, query).map((entry) => entry.key);

describe("letter and reject lookup", () => {
  it("shows everything for an empty search", () => {
    assert.equal(find("  ").length, 6);
  });

  it("finds a code however it is typed", () => {
    for (const query of ["CP75", "cp 75", "IRS notice CP-75", "cp75a"]) assert.deepEqual(find(query), ["audit"], query);
    assert.deepEqual(find("Letter 5071C"), ["identity"]);
    assert.deepEqual(find("ind 507"), ["IND-507-01"]);
    assert.deepEqual(find("reject IND-507-01"), ["IND-507-01"]);
  });

  it("finds a code when only its last two digits have changed", () => {
    assert.deepEqual(find("IND-517-01"), ["IND-517-02"]);
    assert.deepEqual(find("why did I get reject ind-507-04"), ["IND-507-01"]);
    assert.deepEqual(find("IND-518-01"), []);
  });

  it("does not mix up CP79 and CP79A", () => {
    assert.deepEqual(find("CP79"), ["denied"]);
    assert.deepEqual(find("CP79A"), ["ban"]);
  });

  it("lists every match for part of a code", () => {
    assert.deepEqual(find("IND"), ["IND-507-01", "IND-517-02"]);
    assert.deepEqual(find("IND-5"), ["IND-507-01", "IND-517-02"]);
  });

  it("finds entries by everyday words, in any order", () => {
    assert.deepEqual(find("hold refund"), ["identity"]);
    assert.deepEqual(find("8862"), ["denied", "ban"]);
    assert.deepEqual(find("dependent claimed"), ["IND-507-01"]);
    assert.deepEqual(find("no such thing"), []);
  });

  it("finds a code inside a question, and ignores small words", () => {
    for (const query of [
      "what does CP75 mean",
      "my client got a cp 75 notice today",
      "client got 5071 c letter",
      "why reject ind 507 today",
    ]) {
      assert.equal(find(query).length, 1, query);
    }
    const f8962Entries = lookupEntries([], [reject("F8962-070", "Missing Form 8962")]);
    assert.deepEqual(
      findLettersAndRejects(f8962Entries, "how do I fix f 8962 070 reject").map((e) => e.key),
      ["F8962-070"],
    );
    assert.deepEqual(find("why is my refund on hold?"), ["identity"]);
    assert.deepEqual(find("--"), []);
  });

  it("marks a letter as urgent only when it needs a reply", () => {
    assert.deepEqual(entries.filter((entry) => entry.urgent).map((entry) => entry.key), ["audit", "identity"]);
  });

  it("returns structured proof checklists for CP75, 5071C, and 4883C only", async () => {
    const { proofChecklistForEntry, needsLitcHandoff } = await import("./letter-and-reject-lookup");
    const cp75 = entries.find((e) => e.key === "audit")!;
    assert.equal(proofChecklistForEntry(cp75).length, 3);
    assert.equal(needsLitcHandoff(cp75), true);

    const id5071 = entries.find((e) => e.key === "identity")!;
    assert.equal(proofChecklistForEntry(id5071).length, 1);

    const phone4883 = lookupEntries([letter("phone", ["4883C", "6330C"], [])], [])[0]!;
    assert.equal(proofChecklistForEntry(phone4883).length, 1);

    const ban = entries.find((e) => e.key === "ban")!;
    assert.equal(proofChecklistForEntry(ban).length, 0);
    assert.equal(needsLitcHandoff(ban), true);

    const rejectEntry = entries.find((e) => e.key === "IND-507-01")!;
    assert.equal(proofChecklistForEntry(rejectEntry).length, 0);
    assert.equal(needsLitcHandoff(rejectEntry), false);
  });
});
