import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkAnswer } from "@/assistant/check-answer";
import { buildPassages } from "@/assistant/passages";
import { searchPassages } from "@/assistant/search-passages";
import { readGuide, readCorrection } from "@/site-content/read-stored-records";
import type { Correction, Guide } from "@/site-content/site-content-types";

// The chat's core, run on the real sample guides: what it can quote, what it finds, and what it refuses.

const sample = JSON.parse(readFileSync(path.join(process.cwd(), "content/sample-site-content.json"), "utf8")) as { guides: Record<string, unknown>[]; corrections: Record<string, unknown>[] };
const guides = sample.guides.flatMap((record) => readGuide(record) ?? []) as Guide[];
const corrections = sample.corrections.flatMap((record) => readCorrection(record, String(record.id)) ?? []) as Correction[];
const passages = buildPassages({ guides, corrections });

const TOP_RESULTS = 3;

describe("passages", () => {
  it("quotes only published guides", () => {
    const draftSlugs = guides.filter((guide) => guide.status === "draft").map((guide) => guide.slug);
    expect(draftSlugs.length).toBeGreaterThan(0);
    expect(passages.some((passage) => draftSlugs.some((slug) => passage.id.includes(slug)))).toBe(false);
  });

  it("quotes only corrections a moderator verified", () => {
    const unverified = corrections.filter((correction) => correction.status !== "Verified");
    expect(passages.some((passage) => unverified.some((correction) => passage.id === `correction:${correction.id}`))).toBe(false);
  });

  it("keeps the tax year and the primary sources with each guide passage", () => {
    const rule = passages.find((passage) => passage.id.startsWith("guide:qualifying-relative-gross-income-test"));
    expect(rule?.taxYear).toBe(2026);
    expect(rule?.primarySources.length).toBeGreaterThan(0);
  });
});

describe("search", () => {
  it("finds the qualifying relative rule for a plain question", () => {
    const results = searchPassages(passages, "What is the gross income limit for a qualifying relative?", TOP_RESULTS);
    expect(results[0]?.passage.id).toContain("qualifying-relative-gross-income-test");
  });

  it("finds the educator expense guide by its figure", () => {
    const results = searchPassages(passages, "how much can an early childhood educator deduct, 900 hours", TOP_RESULTS);
    expect(results[0]?.passage.id).toContain("educator-expenses");
  });

  it("returns nothing for a question the sources do not touch", () => {
    expect(searchPassages(passages, "cryptocurrency staking rewards", TOP_RESULTS)).toEqual([]);
  });
});

describe("answer check", () => {
  const found = searchPassages(passages, "gross income limit qualifying relative", TOP_RESULTS).map((result) => result.passage);

  it("passes an answer whose figure and citation are in the sources", () => {
    const check = checkAnswer("For 2026 returns the limit is $5,300 [S1].", found);
    expect(check.passed).toBe(true);
    expect(check.checkedFigures).toContain("$5300");
  });

  it("blocks a figure that no cited source contains", () => {
    const check = checkAnswer("The limit is $6,100 [S1].", found);
    expect(check.passed).toBe(false);
    expect(check.unverifiedFigures).toEqual(["$6100"]);
  });

  it("blocks a citation to a source that was not retrieved", () => {
    const check = checkAnswer("The limit is $5,300 [S9].", found);
    expect(check.passed).toBe(false);
    expect(check.unknownCitations).toEqual(["S9"]);
  });

  it("blocks a quotation that is not word for word in a cited source", () => {
    const check = checkAnswer('The guide says "gross income must always be under six thousand dollars" [S1].', found);
    expect(check.passed).toBe(false);
    expect(check.failedQuotes.length).toBe(1);
  });

  it("accepts a figure the person gave in their own question", () => {
    const check = checkAnswer("Your client earned $4,000, which is under the limit of $5,300 [S1].", found, ["My client earned $4,000 last year"]);
    expect(check.passed).toBe(true);
  });
});

describe("written answer gate", () => {
  it("reports no cited passage for an answer with no citation, so the written path rejects it", () => {
    const found = searchPassages(passages, "gross income limit qualifying relative", TOP_RESULTS).map((result) => result.passage);
    const check = checkAnswer("The limit depends on the year.", found);
    expect(check.passed).toBe(true);
    expect(check.citedPassages).toEqual([]);
  });
});
