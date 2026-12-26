import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolvePoolMax } from "./neon";

describe("resolvePoolMax", () => {
  it("defaults to 5 when unset or invalid", () => {
    assert.equal(resolvePoolMax(undefined), 5);
    assert.equal(resolvePoolMax(""), 5);
    assert.equal(resolvePoolMax("   "), 5);
    assert.equal(resolvePoolMax("0"), 5);
    assert.equal(resolvePoolMax("-3"), 5);
    assert.equal(resolvePoolMax("5.5"), 5);
    assert.equal(resolvePoolMax("abc"), 5);
  });

  it("parses valid positive integers and clamps to 50", () => {
    assert.equal(resolvePoolMax("1"), 1);
    assert.equal(resolvePoolMax(" 8 "), 8);
    assert.equal(resolvePoolMax("50"), 50);
    assert.equal(resolvePoolMax("200"), 50);
  });
});
