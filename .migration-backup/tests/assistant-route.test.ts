import { describe, expect, it, vi } from "vitest";

// The chat route: it refuses posts from other sites, refuses taxpayer ID numbers, and streams
// a checked answer for a normal question. No model is configured, so answers are quoted.

vi.stubEnv("SITE_DATA_SOURCE", "sample");
vi.stubEnv("SITE_ORIGIN", "https://roundtable.example.org");

const post = async (text: string, origin = "https://roundtable.example.org") => {
  const { POST } = await import("../app/api/assistant/route.server");
  return POST(
    new Request("https://roundtable.example.org/api/assistant/", {
      method: "POST",
      headers: { "content-type": "application/json", origin, "x-forwarded-for": "203.0.113.9" },
      body: JSON.stringify({ messages: [{ id: "1", role: "user", parts: [{ type: "text", text }] }] }),
    }),
  );
};

describe("assistant route", () => {
  it("refuses a post from another site", async () => {
    expect((await post("gross income limit", "https://other.example.com")).status).toBe(403);
  });

  it("refuses a question that looks like an SSN", async () => {
    expect((await post("client ssn 123-45-6789")).status).toBe(422);
  });

  it("streams a verified, quoted answer with its sources", async () => {
    const response = await post("What is the 2026 gross income limit for a qualifying relative?");
    expect(response.status).toBe(200);
    const body = await response.text();
    expect(body).toContain('"status":"verified"');
    expect(body).toContain("$5,300");
    expect(body).toContain('"type":"data-sources"');
  });
});
