import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { containsPersonalDetails } from "./find-taxpayer-id-numbers.ts";

describe("privacy filter", () => {
  it("blocks SSNs, ITINs, EINs, emails, and phone numbers", () => {
    for (const text of [
      "123-45-6789",
      "123 45 6789",
      "912-70-1234",
      "912.70.1234",
      "912701234",
      "12-3456789",
      "client@example.org",
      "555-234-5678",
      "(555) 234-5678",
    ]) {
      assert.equal(containsPersonalDetails(text), true, text);
    }
  });

  it("allows tax years, dollar amounts, form numbers, and Pub pages", () => {
    for (const text of ["2026 qualifying relative $5,300", "Pub 4012 C-3", "Form 1099-G and VTA 2027-01"]) {
      assert.equal(containsPersonalDetails(text), false, text);
    }
  });
});
