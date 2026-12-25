import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import { createErrataRouter } from "./errata";

function buildApp(rows: Array<Record<string, unknown>>) {
  const app = express();
  app.use(
    "/api",
    createErrataRouter({
      isConfigured: () => true,
      getPool: () => ({ query: async () => ({ rows }) }) as never,
    }),
  );
  return app;
}

async function withServer(app: express.Express, fn: (baseUrl: string) => Promise<void>) {
  const server = await new Promise<ReturnType<express.Express["listen"]>>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  try {
    const address = server.address();
    assert(address && typeof address === "object");
    await fn(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
  }
}

test("GET /api/errata returns JSON list", async () => {
  const app = buildApp([
    {
      id: "c1",
      publication: "Pub 4012",
      taxYear: 2026,
      page: "p. B-25",
      whatIsWrong: "Shifted callout",
      whatToDoInstead: "Use written text",
      status: "Source checked",
      verifiedOn: "2026-12-20",
    },
  ]);
  await withServer(app, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/errata`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { count: number; items: Array<{ id: string }> };
    assert.equal(body.count, 1);
    assert.equal(body.items[0]?.id, "c1");
  });
});

test("GET /api/errata/feed.xml returns valid RSS XML", async () => {
  const app = buildApp([
    {
      id: "c1",
      publication: "Pub 4012",
      taxYear: 2026,
      page: "p. B-25",
      whatIsWrong: "A & B <test>",
      whatToDoInstead: "Check guide",
      status: "Verified",
      verifiedOn: "2026-12-20",
    },
  ]);
  await withServer(app, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/errata/feed.xml`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") ?? "", /rss\+xml/);
    const xml = await res.text();
    assert.match(xml, /<rss version="2.0">/);
    assert.match(xml, /A &amp; B &lt;test&gt;/);
  });
});
