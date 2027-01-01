import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildSitemapXml, sitemapOrigin, toSitemapPath } from "./sitemap";

describe("sitemap helpers", () => {
  it("normalizes paths to the trailing-slash form", () => {
    assert.equal(toSitemapPath("/"), "/");
    assert.equal(toSitemapPath("/guides"), "/guides/");
    assert.equal(toSitemapPath("guides/eitc/"), "/guides/eitc/");
  });

  it("accepts only plain host names", () => {
    assert.equal(
      sitemapOrigin("free-tax-prep-navigator.cloud.run"),
      "https://free-tax-prep-navigator.cloud.run",
    );
    assert.equal(sitemapOrigin("localhost:8080"), "https://localhost:8080");
    assert.equal(sitemapOrigin("evil.example/<script>"), null);
    assert.equal(sitemapOrigin("javascript:alert(1)"), null);
    assert.equal(sitemapOrigin(undefined), null);
  });

  it("builds deduplicated, escaped XML with valid lastmod dates only", () => {
    const xml = buildSitemapXml("https://example.org", [
      { path: "/" },
      { path: "/guides/a&b", lastModified: "2026-01-02" },
      { path: "/guides/a&b/", lastModified: "2026-01-03" },
      { path: "/handouts/1", lastModified: "not-a-date" },
    ]);
    assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>/);
    assert.equal((xml.match(/<url>/g) ?? []).length, 3);
    assert.match(xml, /<loc>https:\/\/example.org\/guides\/a&amp;b\/<\/loc><lastmod>2026-01-02<\/lastmod>/);
    assert.match(xml, /<loc>https:\/\/example.org\/handouts\/1\/<\/loc><\/url>/);
  });
});
