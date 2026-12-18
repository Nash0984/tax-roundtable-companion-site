import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { trimEdgeMarks } from "./text-utils";

describe("trimEdgeMarks", () => {
  it("removes marks from both edges of a word", () => {
    assert.equal(trimEdgeMarks(".5"), "5");
    assert.equal(trimEdgeMarks("limit,"), "limit");
    assert.equal(trimEdgeMarks("-'taxpayer'-"), "taxpayer");
  });

  it("keeps marks inside a word", () => {
    assert.equal(trimEdgeMarks("c-3"), "c-3");
    assert.equal(trimEdgeMarks("$5,300"), "$5,300");
    assert.equal(trimEdgeMarks("a.b"), "a.b");
  });

  it("returns an empty string when the word is only marks", () => {
    assert.equal(trimEdgeMarks("-.,'"), "");
    assert.equal(trimEdgeMarks(""), "");
  });
});
