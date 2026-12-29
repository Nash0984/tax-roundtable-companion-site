import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { freeFilingOptions, type FilingQuestions } from "./free-filing-options";

const limits = { vita: 70_244, irsFreeFile: 95_000 };
const base: FilingQuestions = {
  income: 30_000,
  outsideVolunteerScope: false,
  notRequiredToFile: false,
  home: "elsewhere",
};
const ids = (changes: Partial<FilingQuestions>) =>
  freeFilingOptions({ ...base, ...changes }, limits).map((option) => option.id);

describe("free filing options", () => {
  it("starts with a VITA site for most clients", () => {
    assert.deepEqual(ids({}), ["vita", "getyourrefund-assist", "getyourrefund-self", "irs-free-file"]);
  });

  it("uses each program's own income level", () => {
    assert.ok(!ids({ income: 69_000 }).includes("getyourrefund-assist"));
    assert.ok(ids({ income: 69_000 }).includes("getyourrefund-self"));
    assert.ok(!ids({ income: 89_000 }).includes("getyourrefund-self"));
    assert.ok(ids({ income: 95_000 }).includes("irs-free-file"));
    assert.deepEqual(ids({ income: 95_001 }), ["vita", "fillable-forms"]);
  });

  it("never turns a client away from VITA on income alone, because sites set their own limits", () => {
    const [under] = freeFilingOptions({ ...base, income: 70_244 }, limits);
    const [over] = freeFilingOptions({ ...base, income: 70_245 }, limits);
    assert.equal(under?.name, "VITA or TCE site");
    assert.match(over!.detail, /\$70,244.*no program-wide limit/);
  });

  it("offers SimpleFile only where it exists and only to people who need not file", () => {
    assert.equal(ids({ notRequiredToFile: true, home: "colorado" })[0], "simplefile");
    assert.equal(ids({ notRequiredToFile: true, home: "new-jersey" })[0], "simplefile");
    assert.ok(!ids({ notRequiredToFile: true }).includes("simplefile"));
    assert.ok(!ids({ home: "colorado" }).includes("simplefile"));
  });

  it("refers a return outside volunteer scope, adding Free File options when eligible", () => {
    assert.deepEqual(ids({ outsideVolunteerScope: true, income: 30_000 }), [
      "paid-or-clinic",
      "irs-free-file",
      "fillable-forms",
    ]);
    assert.deepEqual(ids({ outsideVolunteerScope: true, income: 95_001 }), [
      "paid-or-clinic",
      "fillable-forms",
    ]);
  });
});
