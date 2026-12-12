import { describe, expect, it } from "vitest";
import { guideMatchesFilters, readGuideFilters, searchWords, textMatchesQuery } from "./site-search";

const allowed = { years: ["2026", "2025"], topics: ["tax-law-and-forms"], references: ["Pub 4012"], starterSets: ["State tax law"] };

describe("site search", () => {
  it("needs every query word to appear", () => {
    expect(textMatchesQuery("Qualifying relative gross income Pub 4012 C-3", "c-3 4012")).toBe(true);
    expect(textMatchesQuery("Qualifying relative gross income", "income W-2")).toBe(false);
    expect(textMatchesQuery("anything", "   ")).toBe(false);
  });

  it("ignores quote marks and commas", () => {
    expect(searchWords("‘Schedule 1’, \"C-3\"")).toEqual(["schedule", "1", "c-3"]);
  });

  it("filters guides by year, topic, reference and starter set", () => {
    const facts = { taxYear: 2026, topicArea: "tax-law-and-forms", references: ["Pub 4012"], starterSets: [] };
    expect(guideMatchesFilters(facts, { year: "2026", topic: "", reference: "", starterSet: "" })).toBe(true);
    expect(guideMatchesFilters(facts, { year: "2025", topic: "", reference: "", starterSet: "" })).toBe(false);
    expect(guideMatchesFilters(facts, { year: "all", topic: "tax-law-and-forms", reference: "Pub 4012", starterSet: "" })).toBe(true);
    expect(guideMatchesFilters(facts, { year: "all", topic: "", reference: "", starterSet: "State tax law" })).toBe(false);
  });

  it("reads filters from the address and drops unknown values", () => {
    const params = new URLSearchParams("year=1999&topic=tax-law-and-forms&reference=<script>&starter=State+tax+law");
    expect(readGuideFilters(params, allowed, "2026")).toEqual({ year: "2026", topic: "tax-law-and-forms", reference: "", starterSet: "State tax law" });
  });
});
