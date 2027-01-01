import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";
import { score, type EvalCase } from "./assistant-eval.js";

const cases: EvalCase[] = [
  { question: "a", source: "\\$5,300" },
  { question: "b", source: "overtime" },
];
const answered = { status: "verified_answer", evidence: [{ title: "t", section: "s", text: "limit $5,300" }] };
const rejected = { status: "verification_failed", evidence: [{ title: "t", section: "s", text: "Overtime pay" }] };

describe("assistant evaluation", () => {
  it("passes when sources are found and enough answers are shown", () => {
    const result = score(cases, [answered, rejected]);
    assert.deepEqual([result.answered, result.missed, result.leaked, result.failed], [1, [], [], false]);
  });

  it("fails on a missing source, a raw placeholder or too few answers", () => {
    assert.deepEqual(score(cases, [rejected, rejected]).missed, ["a"]);
    const leaked = { ...answered, evidence: [{ title: "t", section: "s", text: "$5,300 {{param:x}}" }] };
    assert.deepEqual(score(cases, [leaked, answered]).leaked, ["a"]);
    const few = score(cases, [{ ...answered, status: "verification_failed" }, rejected]);
    assert.deepEqual([few.answered, few.failed], [0, true]);
  });

  it("stays under the assistant's limit of 30 questions in 15 minutes", () => {
    const stored = JSON.parse(fs.readFileSync(new URL("./assistant-eval.json", import.meta.url), "utf8")) as EvalCase[];
    assert.ok(stored.length >= 20 && stored.length <= 30);
    for (const item of stored) assert.doesNotThrow(() => new RegExp(item.source, "i"));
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
