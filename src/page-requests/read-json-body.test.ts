import { describe, expect, it } from "vitest";
import { readJsonBody } from "./read-json-body";

const post = (body: string) => new Request("https://example.org/", { method: "POST", body, headers: { "Content-Type": "application/json" } });

describe("reading JSON request bodies", () => {
  it("keeps objects and turns anything else into an empty object", async () => {
    expect(await readJsonBody(post('{"answer":"yes"}'))).toEqual({ answer: "yes" });
    for (const body of ["null", "[1]", "not json", '"text"']) expect(await readJsonBody(post(body))).toEqual({});
  });
});
