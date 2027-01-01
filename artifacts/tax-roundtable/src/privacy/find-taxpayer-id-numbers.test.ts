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

  it("blocks names with personal context and common street-address formats", () => {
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

  it("leaves uncued names for the server-side name detector", () => {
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
