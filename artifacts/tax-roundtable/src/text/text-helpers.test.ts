import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { makeSlug } from "./make-slug.ts";
import { removeHtmlElements } from "./remove-html-elements.ts";

describe("removing HTML elements", () => {
  it("keeps positions right after letters that grow when lowercased", () => {
    assert.equal(removeHtmlElements("İİ before<SCRIPT>x()</SCRIPT>after", ["script"]), "İİ before after");
  });

  it("stays fast with many small elements", () => {
    const html = "<p>text</p>" + "<style></style>".repeat(50_000);
    const started = performance.now();
    assert.equal(removeHtmlElements(html, ["script", "style", "noscript"]).trim().startsWith("<p>text</p>"), true);
    assert.ok(performance.now() - started < 1_000);
  });
});

describe("slugs", () => {
  it("uses single hyphens and none at either end", () => {
    assert.equal(makeSlug("  --Pub 4012, page C-3!--  ", 80), "pub-4012-page-c-3");
    assert.equal(makeSlug("!!!", 80), "");
    assert.equal(makeSlug("abc def", 4), "abc");
  });
});
