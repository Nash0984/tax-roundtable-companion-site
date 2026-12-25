import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { typedNumber } from "./typed-number";

describe("typed amounts", () => {
  it("reads an amount with a dollar sign, commas or spaces", () => {
    for (const [typed, read] of [["17,000", "17000"], ["$17,000.50", "17000.50"], [" 1 200 ", "1200"], ["12.", "12."], ["", ""], ["abc", ""]]) {
      assert.equal(typedNumber(typed!), read, typed);
    }
  });

  it("keeps a loss negative, so it never reads as income", () => {
    for (const typed of ["-200", "($200)", "-$200", "$-200"]) assert.equal(Number(typedNumber(typed)), -200, typed);
    assert.equal(typedNumber("-"), "-");
  });

  it("never gives a second decimal point", () => {
    assert.equal(Number(typedNumber("1.2.3")), 1.23);
  });
});
