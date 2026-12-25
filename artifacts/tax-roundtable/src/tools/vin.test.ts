import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cleanVin, vinProblem } from "./vin";

describe("VIN check", () => {
  it("accepts a VIN whose check digit is right, including X", () => {
    for (const vin of ["1HGCM82633A004352", "1M8GDM9AXKP042788", "11111111111111111"]) assert.equal(vinProblem(vin), "", vin);
  });

  it("finds a mistyped character or two swapped ones", () => {
    for (const vin of ["1HGCM82633A004353", "1HGCM82633A005342", "1M8GDM9A1KP042788"]) {
      assert.match(vinProblem(vin), /character in this VIN is wrong/, vin);
    }
  });

  it("rejects the wrong length, letters that are never used, and symbols", () => {
    for (const vin of ["", "1HGCM82633A00435", "1HGCM82633A0043522", "IHGCM82633A004352", "1HGCM82633A00435!"]) {
      assert.match(vinProblem(vin), /valid 17-character VIN/, vin);
    }
  });

  it("cleans spaces, dashes and small letters", () => {
    assert.equal(cleanVin(" 1hgcm826-33a 004352 "), "1HGCM82633A004352");
  });
});
