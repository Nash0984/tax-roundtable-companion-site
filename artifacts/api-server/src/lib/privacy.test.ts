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

  it("blocks names identified by personal context and common street-address formats", () => {
    for (const text of [
      "My client Jane Doe needs help with a filing status question.",
      "My client JOHN DOE needs help with a filing status question.",
      "My client is Maya and needs help with a filing status question.",
      "Taxpayer named Joaquín needs to check a credit.",
      "Taxpayer named María O’Neill needs to check a credit.",
      "My name is Maya.",
      "Please mail the form to 123 Main Street.",
      "My home address is 42 Oak.",
      "The client's address is at 42 Oak.",
      "The client lives at 18 Harper.",
      "Use P.O. Box 71 for the mailing address.",
      "The address is Rural Route 7 Box 12.",
    ]) {
      assert.equal(containsPersonalDetails(text), true, text);
    }
  });

  it("leaves uncued name recognition to the server-side name detector", () => {
    assert.equal(
      containsPersonalDetails("Can Jane qualify for the Earned Income Tax Credit?"),
      false,
    );
    assert.equal(containsPersonalDetails("Would Jane Doe claim the child tax credit?"), false);
    assert.equal(containsPersonalDetails("Is María eligible for the child tax credit?"), false);
  });

  it("does not block common tax phrases as names or addresses", () => {
    for (const text of [
      "What is the 2026 standard deduction for Married Filing Jointly?",
      "Can the Earned Income Tax Credit help my family?",
      "Can IRS publications explain the credit?",
      "The Earned Income Tax Credit is refundable.",
      "Taxpayer is married filing jointly.",
      "Taxpayer is Single.",
      "Taxpayer is a Single parent.",
      "Taxpayer is a Nonresident alien.",
      "Taxpayer is Head of Household.",
      "Taxpayer is Nonresident Alien.",
      "What mailing address is used on Form 1040?",
    ]) {
      assert.equal(containsPersonalDetails(text), false, text);
    }
  });
});
