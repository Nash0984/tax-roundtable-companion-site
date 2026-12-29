import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isBilingualHeading,
  sectionLanguage,
  splitBilingualText,
  splitTitleSpanishToken,
} from "./handout-lang";

describe("handout language helpers", () => {
  it("detects Spanish-only section headings", () => {
    assert.equal(sectionLanguage("Español: Tarjeta de bienvenida (Créditos reembolsables 2026)"), "es");
    assert.equal(sectionLanguage("espanol: Notas"), "es");
    assert.equal(sectionLanguage("English: Four facts for 2026 returns"), undefined);
    assert.equal(sectionLanguage(undefined), undefined);
  });

  it("splits bilingual headings and items when the right side is Spanish", () => {
    assert.equal(isBilingualHeading("Before you leave / Antes de irse"), true);
    assert.deepEqual(
      splitBilingualText(
        "Refunds that include EITC or ACTC cannot go out before Feb. 15. / Los reembolsos con EITC o ACTC no se envían antes del 15 de febrero.",
      ),
      {
        en: "Refunds that include EITC or ACTC cannot go out before Feb. 15.",
        es: "Los reembolsos con EITC o ACTC no se envían antes del 15 de febrero.",
      },
    );
    assert.equal(isBilingualHeading("VITA/TCE"), false);
    assert.equal(splitBilingualText("CP75/5071C"), null);
    assert.equal(splitBilingualText("English / More English"), null);
  });

  it("identifies the Spanish token in a bilingual handout title", () => {
    assert.deepEqual(
      splitTitleSpanishToken("2026 Refundable Credits Greeter Card (English / Español)"),
      {
        before: "2026 Refundable Credits Greeter Card (English / ",
        es: "Español",
        after: ")",
      },
    );
    assert.equal(splitTitleSpanishToken("Frozen-refund proof checklist"), null);
  });
});
