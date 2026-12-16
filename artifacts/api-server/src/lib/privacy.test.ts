import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { containsPersonalDetails } from "./privacy";

describe("containsPersonalDetails", () => {
  it("detects SSN/ITIN, EIN, email addresses, and phone numbers", () => {
    assert.equal(containsPersonalDetails("Client SSN is 123-45-6789"), true);
    assert.equal(containsPersonalDetails("Spaced ITIN 900 12 3456"), true);
    assert.equal(containsPersonalDetails("Dotted number 900.12.3456"), true);
    assert.equal(containsPersonalDetails("Unseparated number 900123456"), true);
    assert.equal(containsPersonalDetails("Employer EIN 12-3456789"), true);
    assert.equal(containsPersonalDetails("Email me at volunteer@example.org"), true);
    assert.equal(containsPersonalDetails("Call (555) 123-4567 for follow-up"), true);
    assert.equal(containsPersonalDetails("Call +1-555-123-4567"), true);
  });

  it("allows tax years, dollar amounts, form numbers, and publication references", () => {
    assert.equal(
      containsPersonalDetails(
        "For Tax Year 2026, what is the $5,300 qualifying relative limit in Pub 4012 page C-5 and Form 1040?",
      ),
      false,
    );
    assert.equal(
      containsPersonalDetails("Rev. Proc. 2025-32 and IRC 152(d) rules"),
      false,
    );
  });

  it("does not identify names or street addresses", () => {
    assert.equal(containsPersonalDetails("Jane Doe, 123 Main Street, Springfield"), false);
  });
});
