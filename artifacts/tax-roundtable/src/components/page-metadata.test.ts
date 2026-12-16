import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatPageTitle, resolvePageMetadata } from "./page-metadata";

describe("page metadata", () => {
  it("uses the configured site title on the home page without duplicating it", () => {
    const page = resolvePageMetadata("/", [], "Free Tax Prep Roundtable");

    assert.equal(page.title, "Free Tax Prep Roundtable");
    assert.equal(formatPageTitle(page.title, "Free Tax Prep Roundtable"), page.title);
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
      "IRS dates and partner events | Roundtable",
    );
  });
});
