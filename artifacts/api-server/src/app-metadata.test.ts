import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { metadataFromGuideRow, updateGuideMetadata, updatePageSiteTitle } from "./app";

describe("initial guide HTML metadata", () => {
  const guide = {
    title: "Intake [Guide](https://example.org)",
    summary: "Use `Form 13614-C` with care.",
    site_title: "Roundtable",
  };

  it("uses live guide titles and summaries for article and print pages", () => {
    assert.deepEqual(metadataFromGuideRow(guide, false), {
      title: "Intake Guide | Roundtable",
      description: "Use Form 13614-C with care.",
    });
    assert.deepEqual(metadataFromGuideRow(guide, true), {
      title: "Print: Intake Guide | Roundtable",
      description: "Use Form 13614-C with care.",
    });
  });

  it("escapes guide metadata and applies the correct crawler directive", () => {
    const html = `<title>old</title>
      <meta name="description" content="old" />
      <meta name="robots" content="index, follow" />
      <meta property="og:title" content="old" />
      <meta property="og:description" content="old" />
      <meta name="twitter:title" content="old" />
      <meta name="twitter:description" content="old" />`;
    const updated = updateGuideMetadata(
      html,
      `Print: A <Guide> | Roundtable`,
      `Use Form 13614-C & review the <source>.`,
      true,
    );

    assert.match(updated, /<title>Print: A &lt;Guide&gt; \| Roundtable<\/title>/);
    assert.match(updated, /name="description" content="Use Form 13614-C &amp; review the &lt;source&gt;."/);
    assert.match(updated, /name="robots" content="noindex, nofollow"/);
    assert.match(updated, /property="og:title" content="Print: A &lt;Guide&gt; \| Roundtable"/);
    assert.match(updated, /name="twitter:description" content="Use Form 13614-C &amp; review the &lt;source&gt;."/);
  });

  it("updates static route titles with the current site title without duplicating the home title", () => {
    const html = `<title>IRS dates and partner events | Old Site</title>
      <meta property="og:title" content="IRS dates and partner events | Old Site" />
      <meta name="twitter:title" content="IRS dates and partner events | Old Site" />`;
    const updated = updatePageSiteTitle(html, "New Site");

    assert.match(updated, /<title>IRS dates and partner events \| New Site<\/title>/);
    assert.match(updated, /property="og:title" content="IRS dates and partner events \| New Site"/);

    const home = updatePageSiteTitle(
      `<title>Old Site</title><meta property="og:title" content="Old Site" /><meta name="twitter:title" content="Old Site" />`,
      "New Site",
    );
    assert.match(home, /<title>New Site<\/title>/);
    assert.doesNotMatch(home, /Old Site/);
  });
});
