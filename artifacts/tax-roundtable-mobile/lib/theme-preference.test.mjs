import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseThemePreference, resolveColorScheme } from "./theme-preference.ts";

describe("mobile theme preference helpers", () => {
  it("parses valid preferences and defaults invalid values to system", () => {
    assert.equal(parseThemePreference("system"), "system");
    assert.equal(parseThemePreference("light"), "light");
    assert.equal(parseThemePreference("dark"), "dark");
    assert.equal(parseThemePreference("auto"), "system");
    assert.equal(parseThemePreference(null), "system");
    assert.equal(parseThemePreference(undefined), "system");
  });

  it("resolves explicit overrides and falls back to system scheme", () => {
    assert.equal(resolveColorScheme("light", "dark"), "light");
    assert.equal(resolveColorScheme("dark", "light"), "dark");
    assert.equal(resolveColorScheme("system", "dark"), "dark");
    assert.equal(resolveColorScheme("system", "light"), "light");
    assert.equal(resolveColorScheme("system", null), "light");
  });
});
