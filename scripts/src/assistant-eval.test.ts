import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";
import { score, type EvalCase } from "./assistant-eval.js";

const cases: EvalCase[] = [
  { question: "a", source: "\\$5,300", answer: "\\$5,300" },
  { question: "b", source: "overtime", answer: "overtime" },
];
const answered = { status: "verified_answer", answer: "“limit $5,300” [S1]", evidence: [{ title: "t", section: "s", text: "limit $5,300" }] };
const rejected = { status: "verification_failed", evidence: [{ title: "t", section: "s", text: "Overtime pay" }] };

describe("assistant evaluation", () => {
  const overtime = { ...rejected, status: "verified_answer", answer: "“Overtime pay” [S1]" };

  it("passes when sources are found and the answers hold the expected facts", () => {
    const result = score(cases, [answered, overtime]);
    assert.deepEqual([result.answered, result.missed, result.leaked, result.offTopic, result.failed], [2, [], [], [], false]);
  });

  it("does not count an answer without the expected fact", () => {
    const result = score(cases, [answered, { ...overtime, answer: "“Keep records.” [S1]" }]);
    assert.deepEqual([result.answered, result.offTopic, result.failed], [1, ["b"], true]);
  });

  it("fails on a missing source, a raw placeholder or too few answers", () => {
    assert.deepEqual(score(cases, [rejected, rejected]).missed, ["a"]);
    const leaked = { ...answered, evidence: [{ title: "t", section: "s", text: "$5,300 {{param:x}}" }] };
    assert.deepEqual(score(cases, [leaked, answered]).leaked, ["a"]);
    const few = score(cases, [{ ...answered, status: "verification_failed" }, rejected]);
    assert.deepEqual([few.answered, few.failed], [0, true]);
  });

  it("stays under the assistant's limit of 30 questions in 15 minutes", () => {
    for (const file of ["./assistant-eval.json", "./assistant-eval-second-set.json"]) {
      const stored = JSON.parse(fs.readFileSync(new URL(file, import.meta.url), "utf8")) as EvalCase[];
      assert.ok(stored.length >= 20 && stored.length <= 30);
      for (const item of stored) assert.doesNotThrow(() => [new RegExp(item.source, "i"), new RegExp(item.answer, "i")]);
    }
  });
});

describe("rejection reasons in the evaluation", () => {
  it("counts how many answers each reason rejected", () => {
    const reply = (reasons: string[]) => ({ status: "verification_failed", verification: { rejectionReasons: reasons } });
    assert.deepEqual(score(cases, [reply(["uncited", "part_of_sentence"]), reply(["uncited"])]).reasons, {
      part_of_sentence: 1,
      uncited: 2,
    });
  });
});
