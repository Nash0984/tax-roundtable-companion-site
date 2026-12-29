import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeNextToggle,
  getResolvedColorScheme,
  parseStoredColorScheme,
} from "./theme";

describe("web color scheme helpers", () => {
  it("parses only valid stored light/dark overrides", () => {
    assert.equal(parseStoredColorScheme("light"), "light");
    assert.equal(parseStoredColorScheme("dark"), "dark");
    assert.equal(parseStoredColorScheme("light dark"), null);
    assert.equal(parseStoredColorScheme("invalid"), null);
    assert.equal(parseStoredColorScheme(null), null);
  });

  it("resolves stored override over system preference", () => {
    assert.equal(getResolvedColorScheme(null, "dark"), "dark");
    assert.equal(getResolvedColorScheme(null, "light"), "light");
    assert.equal(getResolvedColorScheme("light", "dark"), "light");
    assert.equal(getResolvedColorScheme("dark", "light"), "dark");
  });

  it("stores literal override when diverging from system and clears when returning", () => {
    // OS is light: toggle -> dark (stored literally)
    assert.equal(computeNextToggle(null, "light"), "dark");
    // OS switches to dark while user pinned dark: next toggle -> light (stored literally)
    assert.equal(computeNextToggle("dark", "dark"), "light");
    // OS switches back to light while user pinned dark: next toggle -> null (revert to system)
    assert.equal(computeNextToggle("dark", "light"), null);
    // OS is dark: toggle -> light (stored literally)
    assert.equal(computeNextToggle(null, "dark"), "light");
  });
});
