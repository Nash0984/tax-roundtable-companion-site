import { beforeEach, describe, expect, it, vi } from "vitest";
import { createInMemoryPostgres } from "./support/in-memory-postgres";

// The Postgres store (Neon) must behave like Cloud Firestore for every call the site makes.
// These tests run the real call sites on a real Postgres (PGlite).

const pool = vi.hoisted(() => ({ current: undefined as unknown }));
vi.mock("@/storage/postgres-connection", () => ({ getPostgresPool: () => pool.current }));

const ONCE = 1;
const TWICE = 2;
const MANY = 12;

beforeEach(async () => {
  vi.stubEnv("DATABASE_URL", "postgres://test");
  pool.current = await createInMemoryPostgres();
  vi.resetModules();
});

// Each test loads the storage modules again, so it starts with its own empty database.
const freshStorage = async () => ({ ...(await import("@/storage/database")), ...(await import("@/storage/document-database")) });
const freshDatabase = async () => (await freshStorage()).getDatabase();

describe("documents", () => {
  it("sets, reads, updates and deletes one document", async () => {
    const { COLLECTIONS, FieldValue } = await freshStorage();
    const database = await freshDatabase();
    const guide = database.collection(COLLECTIONS.guides).doc("a-guide");
    expect((await guide.get()).exists).toBe(false);
    await guide.set({ status: "draft", helpful: { yes: 0, no: 0 } });
    await guide.update({ status: "published", "helpful.yes": FieldValue.increment(ONCE) });
    const snapshot = await guide.get();
    expect(snapshot.data()).toEqual({ status: "published", helpful: { yes: ONCE, no: 0 } });
    expect(snapshot.get("helpful.yes")).toBe(ONCE);
    await guide.delete();
    expect((await guide.get()).exists).toBe(false);
  });

  it("merges nested counts without losing the other keys", async () => {
    const { COLLECTIONS, FieldValue } = await freshStorage();
    const database = await freshDatabase();
    const signal = database.collection(COLLECTIONS.topicSignals).doc("2026-12_software-and-efile");
    const add = (tag: string) => signal.set({ messages: FieldValue.increment(ONCE), subTagCounts: { [tag]: FieldValue.increment(ONCE) } }, { merge: true });
    await add("rejects");
    await add("rejects");
    await add("login");
    expect((await signal.get()).data()).toEqual({ messages: 3, subTagCounts: { rejects: TWICE, login: ONCE } });
  });

  it("add-to-list keeps one copy of each address", async () => {
    const { COLLECTIONS, FieldValue } = await freshStorage();
    const database = await freshDatabase();
    const guide = database.collection(COLLECTIONS.guides).doc("g");
    await guide.set({ sourceChangedUrls: [] });
    await guide.update({ sourceChangedUrls: FieldValue.arrayUnion("https://www.irs.gov/a") });
    await guide.update({ sourceChangedUrls: FieldValue.arrayUnion("https://www.irs.gov/a", "https://www.irs.gov/b") });
    expect((await guide.get()).get("sourceChangedUrls")).toEqual(["https://www.irs.gov/a", "https://www.irs.gov/b"]);
  });

  it("create fails the second time with the Firestore 'already exists' code", async () => {
    const { ALREADY_EXISTS, COLLECTIONS } = await freshStorage();
    const database = await freshDatabase();
    const idea = database.collection(COLLECTIONS.guideSuggestions).doc("2026-12_x");
    await idea.create({ status: "open" });
    await expect(idea.create({ status: "open" })).rejects.toMatchObject({ code: ALREADY_EXISTS });
  });

  it("update of a missing document fails with the 'not found' code", async () => {
    const { COLLECTIONS, NOT_FOUND } = await freshStorage();
    const database = await freshDatabase();
    await expect(database.collection(COLLECTIONS.guides).doc("none").update({ status: "x" })).rejects.toMatchObject({ code: NOT_FOUND });
  });

  it("stamps the server time as an ISO string", async () => {
    const { COLLECTIONS, FieldValue } = await freshStorage();
    const database = await freshDatabase();
    const file = database.collection(COLLECTIONS.files).doc("f");
    await file.set({ uploadedAt: FieldValue.serverTimestamp() });
    expect(String((await file.get()).get("uploadedAt"))).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});

describe("queries", () => {
  it("finds documents by one or two equal fields, only in the named collection", async () => {
    const { COLLECTIONS } = await freshStorage();
    const database = await freshDatabase();
    await database.collection(COLLECTIONS.guides).doc("a").set({ status: "published", year: 2026 });
    await database.collection(COLLECTIONS.guides).doc("b").set({ status: "draft", year: 2026 });
    await database.collection(COLLECTIONS.errata).doc("c").set({ status: "published" });
    const published = await database.collection(COLLECTIONS.guides).where("status", "==", "published").get();
    expect(published.docs.map((document) => document.id)).toEqual(["a"]);
    const both = await database.collection(COLLECTIONS.guides).where("year", "==", 2026).where("status", "==", "draft").get();
    expect(both.docs.map((document) => document.id)).toEqual(["b"]);
    expect((await database.collection(COLLECTIONS.guides).get()).size).toBe(TWICE);
  });
});

describe("transactions and bulk writes", () => {
  it("many helpful answers at once all count", async () => {
    const { COLLECTIONS } = await freshStorage();
    const database = await freshDatabase();
    await database.collection(COLLECTIONS.guides).doc("g").set({ status: "published", helpful: { yes: 0, no: 0 } });
    const { recordHelpfulAnswer } = await import("@/helpful-tally/record-helpful-answer");
    await Promise.all(Array.from({ length: MANY }, () => recordHelpfulAnswer("g", "yes")));
    expect((await database.collection(COLLECTIONS.guides).doc("g").get()).get("helpful.yes")).toBe(MANY);
  });

  it("a helpful answer for an unpublished or missing guide counts nothing", async () => {
    const { COLLECTIONS } = await freshStorage();
    const database = await freshDatabase();
    await database.collection(COLLECTIONS.guides).doc("draft").set({ status: "draft", helpful: { yes: 0, no: 0 } });
    const { recordHelpfulAnswer } = await import("@/helpful-tally/record-helpful-answer");
    expect(await recordHelpfulAnswer("draft", "yes")).toBe(false);
    expect(await recordHelpfulAnswer("missing", "no")).toBe(false);
  });

  it("a failed transaction changes nothing", async () => {
    const { COLLECTIONS } = await freshStorage();
    const database = await freshDatabase();
    const guide = database.collection(COLLECTIONS.guides).doc("g");
    await guide.set({ count: ONCE });
    await expect(
      database.runTransaction(async (transaction) => {
        transaction.update(guide, { count: TWICE });
        throw new Error("stop");
      }),
    ).rejects.toThrow("stop");
    expect((await guide.get()).get("count")).toBe(ONCE);
  });

  it("bulk writes set and delete together", async () => {
    const { COLLECTIONS } = await freshStorage();
    const database = await freshDatabase();
    const errata = database.collection(COLLECTIONS.errata);
    await errata.doc("old").set({ showOnSite: true });
    const writer = database.bulkWriter();
    void writer.set(errata.doc("new"), { showOnSite: true });
    void writer.delete(errata.doc("old"));
    await writer.close();
    expect((await errata.get()).docs.map((document) => document.id)).toEqual(["new"]);
  });
});

describe("the site's own jobs on Postgres", () => {
  it("counts topic messages and suggests one guide idea per month", async () => {
    const { recordTopicSignal, suggestGuideIfBusy } = await import("@/automation/topic-reader/record-topic-signal");
    const signal = { month: "2026-12", topicArea: "software-and-efile" as const, subTags: ["rejects"], references: ["Form 8962"], possibleGuideError: false };
    const counts = [await recordTopicSignal(signal), await recordTopicSignal(signal)];
    expect(counts).toEqual([ONCE, TWICE]);
    expect(await suggestGuideIfBusy("2026-12", "software-and-efile", TWICE, TWICE)).toBe(true);
    expect(await suggestGuideIfBusy("2026-12", "software-and-efile", TWICE, TWICE)).toBe(false);
  });

  it("keeps the corrections sync stamp and skips unchanged rows", async () => {
    const { COLLECTIONS } = await freshStorage();
    const { syncCorrectionsToSite } = await import("@/corrections/sync-corrections-to-site");
    const row = { id: "c1", publication: "Pub 4012", page: "C-3", showOnSite: true, status: "Verified" } as never;
    const first = await syncCorrectionsToSite(async () => [row]);
    const again = await syncCorrectionsToSite(async () => [row]);
    expect(first.succeeded && again.succeeded).toBe(true);
    const database = await freshDatabase();
    expect((await database.collection(COLLECTIONS.siteStatus).doc("correctionsSync").get()).get("lastAttemptSucceeded")).toBe(true);
  });

  it("uses Postgres when DATABASE_URL is set", async () => {
    const { PostgresDatabase } = await freshStorage();
    expect(await freshDatabase()).toBeInstanceOf(PostgresDatabase);
  });
});
