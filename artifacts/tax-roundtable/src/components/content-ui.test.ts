import assert from "node:assert/strict";
import { it } from "node:test";
import { safeHttpsHref } from "./content-ui";

it("links out only to https addresses", () => {
  assert.equal(safeHttpsHref("https://www.irs.gov/pub/irs-pdf/p4012.pdf"), "https://www.irs.gov/pub/irs-pdf/p4012.pdf");
  for (const href of ["http://example.com/a.pdf", "javascript:alert(1)", "data:text/html,x", "not a link", ""]) {
    assert.equal(safeHttpsHref(href), "", href);
  }
});
