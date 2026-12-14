import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import express from "express";
import app from "../app";
import { apiNotFoundHandler, errorHandler } from "../middlewares/error-handler";

async function startServer(
  handler: express.Express,
): Promise<{ server: http.Server; baseUrl: string }> {
  const server = http.createServer(handler);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address() as AddressInfo;
  return { server, baseUrl: `http://127.0.0.1:${address.port}` };
}

async function stopServer(server: http.Server | undefined): Promise<void> {
  if (!server) return;
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
}

describe("API JSON error handling", () => {
  let server: http.Server;
  let baseUrl: string;

  before(async () => {
    const started = await startServer(app);
    server = started.server;
    baseUrl = started.baseUrl;
  });

  after(async () => {
    await stopServer(server);
  });

  it("returns 404 JSON for unknown GET /api routes", async () => {
    const res = await fetch(`${baseUrl}/api/does-not-exist`);
    assert.equal(res.status, 404);
    assert.match(res.headers.get("content-type") ?? "", /^application\/json\b/i);

    const body = await res.json();
    assert.deepEqual(body, {
      error: "API route not found.",
      code: "NOT_FOUND",
    });
  });

  it("returns 404 JSON for unknown POST /api routes with query strings", async () => {
    const res = await fetch(`${baseUrl}/api/unknown/nested?foo=bar`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ok: true }),
    });
    assert.equal(res.status, 404);
    assert.match(res.headers.get("content-type") ?? "", /^application\/json\b/i);

    const body = await res.json();
    assert.deepEqual(body, {
      error: "API route not found.",
      code: "NOT_FOUND",
    });
  });

  it("returns 400 JSON for malformed JSON request bodies", async () => {
    const res = await fetch(`${baseUrl}/api/errata/reports`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: '{"publication": "Pub 4012",',
    });
    assert.equal(res.status, 400);
    assert.match(res.headers.get("content-type") ?? "", /^application\/json\b/i);

    const rawText = await res.text();
    assert.doesNotMatch(rawText, /<html|<!doctype/i);
    assert.deepEqual(JSON.parse(rawText), {
      error: "Request body contains malformed JSON.",
      code: "INVALID_JSON",
    });
  });

  it("returns 413 JSON for oversized JSON payloads (> 64kb)", async () => {
    const oversizedPayload = JSON.stringify({
      publication: "Pub 4012",
      whatIsWrong: "x".repeat(70 * 1024),
    });

    const res = await fetch(`${baseUrl}/api/errata/reports`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: oversizedPayload,
    });
    assert.equal(res.status, 413);
    assert.match(res.headers.get("content-type") ?? "", /^application\/json\b/i);

    const rawText = await res.text();
    assert.doesNotMatch(rawText, /<html|<!doctype/i);
    assert.deepEqual(JSON.parse(rawText), {
      error: "Request body exceeds the 64kb size limit.",
      code: "PAYLOAD_TOO_LARGE",
    });
  });

  it("returns 413 JSON for oversized urlencoded payloads (> 64kb)", async () => {
    const oversizedForm = `data=${"a".repeat(70 * 1024)}`;

    const res = await fetch(`${baseUrl}/api/errata/reports`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: oversizedForm,
    });
    assert.equal(res.status, 413);
    assert.match(res.headers.get("content-type") ?? "", /^application\/json\b/i);

    const body = await res.json();
    assert.deepEqual(body, {
      error: "Request body exceeds the 64kb size limit.",
      code: "PAYLOAD_TOO_LARGE",
    });
  });
});

describe("API unexpected error handling", () => {
  let server: http.Server;
  let baseUrl: string;

  before(async () => {
    const testApp = express();
    testApp.use(express.json({ limit: "64kb" }));
    testApp.get("/api/boom-sync", () => {
      throw new Error("Sensitive internal sync failure");
    });
    testApp.get("/api/boom-async", async () => {
      throw new Error("Sensitive internal async failure");
    });
    testApp.use("/api", apiNotFoundHandler);
    testApp.use(errorHandler);

    const started = await startServer(testApp);
    server = started.server;
    baseUrl = started.baseUrl;
  });

  after(async () => {
    await stopServer(server);
  });

  it("returns 500 JSON without leaking stack traces or messages for synchronous throws", async () => {
    const res = await fetch(`${baseUrl}/api/boom-sync`);
    assert.equal(res.status, 500);
    assert.match(res.headers.get("content-type") ?? "", /^application\/json\b/i);

    const rawText = await res.text();
    assert.doesNotMatch(rawText, /Sensitive internal/i);
    assert.doesNotMatch(rawText, /\bat\s+.*:\d+:\d+/);
    assert.doesNotMatch(rawText, /<html|<!doctype/i);
    assert.deepEqual(JSON.parse(rawText), {
      error: "Internal server error.",
      code: "INTERNAL_SERVER_ERROR",
    });
  });

  it("returns 500 JSON without leaking stack traces or messages for async rejections", async () => {
    const res = await fetch(`${baseUrl}/api/boom-async`);
    assert.equal(res.status, 500);
    assert.match(res.headers.get("content-type") ?? "", /^application\/json\b/i);

    const rawText = await res.text();
    assert.doesNotMatch(rawText, /Sensitive internal/i);
    assert.doesNotMatch(rawText, /\bat\s+.*:\d+:\d+/);
    assert.doesNotMatch(rawText, /<html|<!doctype/i);
    assert.deepEqual(JSON.parse(rawText), {
      error: "Internal server error.",
      code: "INTERNAL_SERVER_ERROR",
    });
  });
});
