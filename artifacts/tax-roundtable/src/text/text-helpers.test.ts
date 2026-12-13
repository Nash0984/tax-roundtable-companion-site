import { describe, expect, it } from "vitest";
import { makeSlug } from "./make-slug";
import { removeHtmlElements } from "./remove-html-elements";

describe("removing HTML elements", () => {
  it("keeps positions right after letters that grow when lowercased", () => {
    expect(removeHtmlElements("İİ before<SCRIPT>x()</SCRIPT>after", ["script"])).toBe("İİ before after");
  });

  it("stays fast with many small elements", () => {
    const html = "<p>text</p>" + "<style></style>".repeat(50_000);
    const started = performance.now();
    expect(removeHtmlElements(html, ["script", "style", "noscript"]).trim().startsWith("<p>text</p>")).toBe(true);
    expect(performance.now() - started).toBeLessThan(1_000);
  });
});

describe("slugs", () => {
  it("uses single hyphens and none at either end", () => {
    expect(makeSlug("  --Pub 4012, page C-3!--  ", 80)).toBe("pub-4012-page-c-3");
    expect(makeSlug("!!!", 80)).toBe("");
    expect(makeSlug("abc def", 4)).toBe("abc");
  });
});
