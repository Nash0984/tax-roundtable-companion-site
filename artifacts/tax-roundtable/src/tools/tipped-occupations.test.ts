import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { TippedOccupationRecord } from "../lib/site-data";
import { filterTippedOccupations, tippedOccupationCategories } from "./tipped-occupations.ts";

const sample: TippedOccupationRecord[] = [
  {
    code: "101",
    category: "Beverage and food service",
    title: "Bartenders",
    description: "Mix and serve drinks or other refreshments to patrons.",
    examples: "Barkeep, mixologist, taproom attendant, sommelier",
    socCodes: "35-3011",
    authorityCitation: "26 CFR 1.224-1 (T.D. 10044)",
    authorityUrl:
      "https://www.irs.gov/forms-pubs/occupations-that-customarily-and-regularly-received-tips-on-or-before-dec-31-2024",
    verifiedOn: "2026-12-27",
  },
  {
    code: "102",
    category: "Beverage and food service",
    title: "Wait staff",
    description: "Take orders and serve food and beverages to patrons at tables.",
    examples: "Cocktail waitress, dining car server, banquet staff",
    socCodes: "35-3031",
    authorityCitation: "26 CFR 1.224-1 (T.D. 10044)",
    authorityUrl:
      "https://www.irs.gov/forms-pubs/occupations-that-customarily-and-regularly-received-tips-on-or-before-dec-31-2024",
    verifiedOn: "2026-12-27",
  },
  {
    code: "808",
    category: "Transportation and delivery",
    title: "Rickshaw, pedicab, and carriage drivers",
    description: "Operate rickshaw, pedicab, or carriage to transport passengers.",
    examples: "Horse drawn carriage driver, bike taxi driver",
    socCodes: "53-6099",
    authorityCitation: "26 CFR 1.224-1 (T.D. 10044)",
    authorityUrl:
      "https://www.irs.gov/forms-pubs/occupations-that-customarily-and-regularly-received-tips-on-or-before-dec-31-2024",
    verifiedOn: "2026-12-27",
  },
];

describe("tippedOccupationCategories", () => {
  it("derives distinct categories in database order", () => {
    assert.deepEqual(tippedOccupationCategories(sample), [
      "Beverage and food service",
      "Transportation and delivery",
    ]);
  });
});

describe("filterTippedOccupations", () => {
  it("matches exact TTOC codes with or without the TTOC prefix", () => {
    assert.deepEqual(
      filterTippedOccupations(sample, "101", null).map((r) => r.code),
      ["101"],
    );
    assert.deepEqual(
      filterTippedOccupations(sample, "TTOC 101", null).map((r) => r.code),
      ["101"],
    );
  });

  it("matches illustrative examples and multi-word queries", () => {
    assert.deepEqual(
      filterTippedOccupations(sample, "mixologist", null).map((r) => r.code),
      ["101"],
    );
    assert.deepEqual(
      filterTippedOccupations(sample, "bike taxi", null).map((r) => r.code),
      ["808"],
    );
    assert.deepEqual(
      filterTippedOccupations(sample, "food banquet", null).map((r) => r.code),
      ["102"],
    );
  });

  it("combines category filters with search queries", () => {
    assert.deepEqual(
      filterTippedOccupations(sample, "serve", "Beverage and food service").map((r) => r.code),
      ["101", "102"],
    );
    assert.deepEqual(
      filterTippedOccupations(sample, "mixologist", "Transportation and delivery"),
      [],
    );
  });

  it("returns an empty array when nothing matches", () => {
    assert.deepEqual(filterTippedOccupations(sample, "software engineer", null), []);
  });
});
