import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

// @workspace/api-client-react resolves its own copy of React Query. Without this
// setting the bundle holds two, and the moderator desk crashes for moderators.
describe("web bundle", () => {
  it("keeps one copy of React Query", () => {
    const config = readFileSync(new URL("../../vite.config.ts", import.meta.url), "utf8");
    assert.match(config, /dedupe: \[[^\]]*'@tanstack\/react-query'/);
  });
});
