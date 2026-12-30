import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { GuideSection } from "@/site-content/site-content-types";
import { PrintGuideSections } from "./print-guide-page";

// tsx executes .tsx files with the classic JSX runtime during Node tests.
(globalThis as { React?: typeof React }).React = React;

describe("PrintGuideSections", () => {
  it("renders paragraph, steps, bullets, and tables with duplicate cells without throwing", () => {
    const sections: GuideSection[] = [
      {
        heading: "All block kinds",
        blocks: [
          { kind: "paragraph", text: "Plain summary text with `Pub 4012`." },
          { kind: "steps", items: ["Step one", "Step two"] },
          { kind: "bullets", items: ["Bullet alpha", "Bullet beta"] },
          {
            kind: "table",
            caption: "Duplicate cell test",
            columns: ["Item", "2026", "2025"],
            rows: [["Credit cap", "$1,000", "$1,000"]],
          },
        ],
      },
    ];

    const html = renderToStaticMarkup(React.createElement(PrintGuideSections, { sections }));
    assert.match(html, /All block kinds/);
    assert.match(html, /Plain summary text with Pub 4012\./);
    assert.match(html, /<ol><li>Step one<\/li><li>Step two<\/li><\/ol>/);
    assert.match(html, /<ul class="content-bullets"><li>Bullet alpha<\/li><li>Bullet beta<\/li><\/ul>/);
    assert.match(html, /<table class="limits" aria-label="All block kinds">/);
    assert.match(html, /<th scope="col">Item<\/th>/);
    assert.match(html, /<td>\$1,000<\/td><td>\$1,000<\/td>/);
  });
});
