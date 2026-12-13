import { describe, expect, it } from "vitest";
import { readFormFields, readJsonBody } from "./read-json-body";

const post = (body: string) => new Request("https://example.org/", { method: "POST", body, headers: { "Content-Type": "application/json" } });

describe("reading JSON request bodies", () => {
  it("keeps objects and turns anything else into an empty object", async () => {
    expect(await readJsonBody(post('{"answer":"yes"}'))).toEqual({ answer: "yes" });
    for (const body of ["null", "[1]", "not json", '"text"']) expect(await readJsonBody(post(body))).toEqual({});
  });
});

describe("size limits on form posts", () => {
  it("refuses a body over the limit, with or without a declared length", async () => {
    expect(await readFormFields(post(JSON.stringify({ whatIsWrong: "x".repeat(70_000) })))).toBe("too-large");
    const streamed = new Request("https://example.org/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode("x".repeat(70_000))); controller.close(); } }),
      duplex: "half",
    } as RequestInit);
    expect(await readFormFields(streamed)).toBe("too-large");
    expect(await readJsonBody(post("x".repeat(70_000)))).toEqual({});
  });

  it("reads a plain form post sent without JavaScript", async () => {
    const form = new Request("https://example.org/", { method: "POST", body: "publication=4012&page=C-3", headers: { "Content-Type": "application/x-www-form-urlencoded" } });
    expect(await readFormFields(form)).toEqual({ publication: "4012", page: "C-3" });
  });
});

