import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { TaxParameterRecord } from "@/lib/site-data";
import { taxNumberTopics } from "./tax-number-table";

const number = (
  key: string,
  taxYear: number,
  valueNumeric: number | null,
  more: Partial<TaxParameterRecord> = {},
): TaxParameterRecord => ({
  id: `${key}-${taxYear}`,
  parameterKey: key,
  label: key,
  jurisdiction: "US-FED",
  taxYear,
  effectiveFrom: "",
  effectiveTo: null,
  valueType: "currency",
  valueNumeric,
  valueText: valueNumeric === null ? "" : `$${valueNumeric}`,
  unit: "USD",
  authorityCitation: "",
  authorityUrl: "",
  status: "active",
  verifiedOn: "",
  notes: "",
  topic: "Standard deduction",
  sortOrder: 10,
  ...more,
});
const change = (...parameters: TaxParameterRecord[]) => taxNumberTopics(parameters, YEAR)[0]!.rows[0]!.change;

const YEAR = 2026;
const LAST_YEAR = YEAR - 1;

describe("tax number table", () => {
  it("puts each year of a number on one row", () => {
    const [topic] = taxNumberTopics([number("a", YEAR, 16100), number("a", LAST_YEAR, 15750)], YEAR);
    assert.equal(topic!.rows.length, 1);
    assert.equal(topic!.rows[0]!.current!.valueNumeric, 16100);
    assert.equal(topic!.rows[0]!.prior!.valueNumeric, 15750);
  });

  it("keeps topics and rows in their set order, not the alphabet", () => {
    const topics = taxNumberTopics(
      [
        number("b", YEAR, 1, { sortOrder: 2020 }),
        number("z", YEAR, 1, { sortOrder: 2010 }),
        number("y", YEAR, 1, { topic: "Who must file", sortOrder: 1010 }),
      ],
      YEAR,
    );
    assert.deepEqual(
      topics.map((t) => [t.topic, t.rows.map((r) => r.key)]),
      [
        ["Who must file", ["y"]],
        ["Standard deduction", ["z", "b"]],
      ],
    );
  });

  it("shows a change in the number's own unit", () => {
    assert.equal(change(number("a", YEAR, 16100), number("a", LAST_YEAR, 15750)), "+$350");
    assert.equal(change(number("a", YEAR, 5), number("a", LAST_YEAR, 5)), "Same");
    const cents = { valueType: "decimal", unit: "cents per mile" };
    assert.equal(change(number("a", YEAR, 20.5, cents), number("a", LAST_YEAR, 21, cents)), "-0.5 cents");
    const percent = { valueType: "percent" };
    assert.equal(change(number("a", YEAR, 90, percent), number("a", LAST_YEAR, 100, percent)), "-10 points");
  });

  it("claims no change for a new number or a different range", () => {
    assert.equal(change(number("a", YEAR, 1000)), "");
    const range = (year: number, valueText: string) => number("a", year, null, { valueText, valueType: "text" });
    assert.equal(change(range(YEAR, "$175,000 to $205,000"), range(LAST_YEAR, "$170,000 to $200,000")), "");
    assert.equal(change(range(YEAR, "$80,000 to $90,000"), range(LAST_YEAR, "$80,000 to $90,000")), "Same");
  });

  it("leaves out years that are not shown", () => {
    assert.deepEqual(taxNumberTopics([number("a", 2023, 1)], YEAR), []);
  });
});
