import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canonicalUrlForPath,
  DEFAULT_SITE_TITLE,
  formatPageTitle,
  getFormattedPageMetadata,
  PAGE_METADATA_PATHS,
  resolvePageMetadata,
} from "./page-metadata";

describe("page metadata", () => {
  it("uses the configured site title on the home page without duplicating it", () => {
    const page = resolvePageMetadata("/", [], "Free Tax Prep Navigator");

    assert.equal(page.title, "Free Tax Prep Navigator");
    assert.equal(formatPageTitle(page.title, "Free Tax Prep Navigator"), page.title);
  });

  it("uses guide titles and summaries for guide and print routes", () => {
    const guides = [
      {
        slug: "intake",
        title: "Intake [Guide](https://example.org)",
        summary: "Use `Form 13614-C` with care.",
      },
    ];

    assert.deepEqual(resolvePageMetadata("/guides/intake", guides, "Roundtable"), {
      title: "Intake Guide",
      description: "Use Form 13614-C with care.",
      noIndex: false,
    });
    assert.deepEqual(resolvePageMetadata("/guides/intake/print", guides, "Roundtable"), {
      title: "Print: Intake Guide",
      description: "Use Form 13614-C with care.",
      noIndex: true,
    });
  });

  it("keeps private routes out of search results and gives public routes a title", () => {
    assert.equal(resolvePageMetadata("/search", [], "").noIndex, true);
    assert.equal(resolvePageMetadata("/calendar", [], "").noIndex, false);
    assert.equal(
      formatPageTitle(resolvePageMetadata("/calendar", [], "").title, "Roundtable"),
      "IRS dates and training events | Roundtable",
    );
  });

  it("titles each handout from live handout metadata when available, falling back to its address", () => {
    assert.equal(
      resolvePageMetadata("/handouts/you-owe-now-what", [], "").title,
      "Handout: you owe now what",
    );
    const resolved = resolvePageMetadata("/handouts/you-owe-now-what", [], "", [
      {
        id: "you-owe-now-what",
        title: "You owe tax. Now what?",
        summary: "Payment plan steps for balance-due returns.",
      },
    ]);
    assert.equal(resolved.title, "You owe tax. Now what?");
    assert.equal(resolved.description, "Payment plan steps for balance-due returns.");
    assert.ok(PAGE_METADATA_PATHS.includes("/handouts"));
  });

  it("normalizes per-route canonical URLs", () => {
    assert.equal(canonicalUrlForPath("/"), "https://free-tax-prep-navigator.cloud.run/");
    assert.equal(canonicalUrlForPath("/tools"), "https://free-tax-prep-navigator.cloud.run/tools/");
    assert.equal(
      canonicalUrlForPath("/handouts/you-owe-now-what?print=1"),
      "https://free-tax-prep-navigator.cloud.run/handouts/you-owe-now-what/",
    );
  });

  it("provides prerender paths and shared crawler metadata for route variants", () => {
    assert.ok(PAGE_METADATA_PATHS.includes("/calendar"));
    assert.deepEqual(
      getFormattedPageMetadata("/guides/intake/print", [], DEFAULT_SITE_TITLE),
      {
        title: "Print guide | Free Tax Prep Navigator",
        description: "Printer-friendly version of a VITA/TCE volunteer guide.",
        noIndex: true,
      },
    );
    assert.deepEqual(
      getFormattedPageMetadata("/guides/intake", [], DEFAULT_SITE_TITLE),
      {
        title: "How-to guide | Free Tax Prep Navigator",
        description: "Practical VITA/TCE volunteer guidance with current IRS sources and scope notes.",
        noIndex: false,
      },
    );
  });
});
