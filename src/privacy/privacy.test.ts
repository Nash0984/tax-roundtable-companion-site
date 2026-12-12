import { describe, expect, it } from "vitest";
import { looksLikeTaxpayerIdNumber } from "./find-taxpayer-id-numbers";
import { scrubPersonalDetails } from "./scrub-personal-details";

describe("taxpayer id numbers", () => {
  it.each(["123-45-6789", "ssn 123 45 6789", "912.70.1234", "12-3456789", "123456789"])("blocks %s", (text) => {
    expect(looksLikeTaxpayerIdNumber(text)).toBe(true);
  });

  it.each(["Schedule 1", "C-3", "IND-181-01", "Form 13614-C", "1099-NEC", "Pub 4012", "2026", "R0000-504-02", "1234567890"])("allows %s", (text) => {
    expect(looksLikeTaxpayerIdNumber(text)).toBe(false);
  });
});

describe("scrubbing list messages", () => {
  it("removes personal details and keeps tax words", () => {
    const message =
      "Client 123-45-6789, born March 3, 1961, DOB 03/04/1961, call (215) 555-0100 or jo@example.org. " +
      "Routing 021000021, account # 12345678. EIN 12-3456789. Pub 4012 page C-3 shows $5,200 for 2026.";
    const scrubbed = scrubPersonalDetails(message);
    for (const detail of ["123-45-6789", "March 3, 1961", "03/04/1961", "555-0100", "jo@example.org", "021000021", "12345678", "12-3456789"]) {
      expect(scrubbed).not.toContain(detail);
    }
    expect(scrubbed).toContain("Pub 4012 page C-3 shows $5,200 for 2026.");
  });
});

describe("privacy patterns on long or unusual text", () => {
  it("still finds labeled bank numbers and a short email address", () => {
    const scrubbed = scrubPersonalDetails("acct no. 1234 5678 and a@b.co, account: 98765, acct # 1234 - 5678, Account number:\n123456");
    for (const detail of ["1234 5678", "a@b.co", "98765", "1234 - 5678", "123456"]) expect(scrubbed).not.toContain(detail);
  });

  it("finishes quickly on long text that almost matches", () => {
    const longText = `${"a".repeat(50_000)}@ ${"1 ".repeat(20_000)} account ${" ".repeat(20_000)}x`;
    const started = performance.now();
    scrubPersonalDetails(longText);
    looksLikeTaxpayerIdNumber(longText);
    expect(performance.now() - started).toBeLessThan(1_000);
  });
});

