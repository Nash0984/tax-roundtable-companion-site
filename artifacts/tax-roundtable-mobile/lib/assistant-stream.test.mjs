import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assistantRequestError,
  buildVerifiedAssistantHistory,
  getAssistantDelta,
} from "./assistant-stream.ts";

describe("mobile assistant stream protocol", () => {
  it("accepts only verified delta events", () => {
    assert.equal(getAssistantDelta("delta", { text: "Source-backed answer." }), "Source-backed answer.");
    assert.equal(getAssistantDelta("token", { delta: "unverified text" }), null);
    assert.equal(getAssistantDelta("delta", { text: 1 }), null);
  });

  it("sends only the latest three verified turns within server limits", () => {
    const history = buildVerifiedAssistantHistory([
      { role: "user", content: "Question one" },
      { role: "assistant", content: "Answer one", verified: true },
      { role: "user", content: "Question two" },
      { role: "assistant", content: "Unverified answer", verified: false },
      { role: "user", content: "Question three" },
      { role: "assistant", content: "Answer three", verified: true },
      { role: "user", content: "q".repeat(500) },
      { role: "assistant", content: "a".repeat(1300), verified: true },
      { role: "user", content: "Question five" },
      { role: "assistant", content: "Answer five", verified: true },
    ]);

    assert.deepEqual(history.map((turn) => turn.question), [
      "Question three",
      "q".repeat(400),
      "Question five",
    ]);
    assert.equal(history[1].answer.length, 1200);
  });

  it("maps privacy responses to safe messages without reflecting submitted text", () => {
    const blocked = assistantRequestError(422, {
      code: "PRIVACY_BLOCKED",
      error: "Question contained Jane Example.",
    });
    assert.equal(blocked.code, "PRIVACY_BLOCKED");
    assert.match(blocked.message, /Remove those details/i);
    assert.doesNotMatch(blocked.message, /Jane Example/);

    const unavailable = assistantRequestError(503, {
      code: "PRIVACY_SCREENING_UNAVAILABLE",
      error: "Question content leaked from an internal error.",
    });
    assert.equal(unavailable.code, "PRIVACY_SCREENING_UNAVAILABLE");
    assert.match(unavailable.message, /was not sent to the model/i);
    assert.doesNotMatch(unavailable.message, /leaked/i);
  });
});
