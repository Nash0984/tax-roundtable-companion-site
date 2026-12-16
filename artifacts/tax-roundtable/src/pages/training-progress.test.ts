import assert from "node:assert/strict";
import test from "node:test";
import {
  parseCompletedTrainingSteps,
  toggleCompletedTrainingStep,
} from "./training-progress";

test("parseCompletedTrainingSteps accepts only known, unique checklist steps", () => {
  assert.deepEqual(
    parseCompletedTrainingSteps(
      JSON.stringify(["tax-law", "tax-law", "unknown", 42, "practice-lab"]),
      ["ethics-intake", "tax-law", "practice-lab", "certification"],
    ),
    ["tax-law", "practice-lab"],
  );
});

test("parseCompletedTrainingSteps safely handles empty, malformed, and old values", () => {
  const validIds = ["ethics-intake", "tax-law", "practice-lab", "certification"];
  assert.deepEqual(parseCompletedTrainingSteps(null, validIds), []);
  assert.deepEqual(parseCompletedTrainingSteps("not-json", validIds), []);
  assert.deepEqual(parseCompletedTrainingSteps(JSON.stringify({ done: true }), validIds), []);
});

test("toggleCompletedTrainingStep checks and unchecks one step without losing others", () => {
  const initial = ["ethics-intake", "tax-law"];
  const orderedIds = ["ethics-intake", "tax-law", "practice-lab", "certification"];

  assert.deepEqual(toggleCompletedTrainingStep(initial, "practice-lab", orderedIds), [
    "ethics-intake",
    "tax-law",
    "practice-lab",
  ]);
  assert.deepEqual(toggleCompletedTrainingStep(initial, "ethics-intake", orderedIds), ["tax-law"]);
});
