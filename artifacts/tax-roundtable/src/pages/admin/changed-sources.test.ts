import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { runWarning } from "./changed-sources";

const now = new Date("2026-12-31T12:00:00Z");
const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString();

describe("source check warning", () => {
  it("warns when the check has never run or stopped finishing", () => {
    assert.equal(runWarning(null, now), "The source check has not run yet.");
    assert.equal(runWarning(hoursAgo(47), now), null);
    assert.equal(
      runWarning(hoursAgo(49), now),
      "The source check has not finished since December 29, 2026.",
    );
  });
});
