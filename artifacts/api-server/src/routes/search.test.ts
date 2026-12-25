import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import { createSearchRouter } from "./search";

function buildTestApp(opts: { configured?: boolean; queryImpl?: () => Promise<{ rows: unknown[] }> } = {}) {
  const app = express();
  const mockPool = {
    query: opts.queryImpl ?? (async () => ({ rows: [] })),
  };
  app.use(
    "/api",
    createSearchRouter({
      isConfigured: () => opts.configured ?? true,
      getPool: () => mockPool as never,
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

test("GET /api/search returns empty result set when query is blank", async () => {
  await withServer(buildTestApp(), async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/search`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { total: number; guides: unknown[] };
    assert.equal(body.total, 0);
    assert.deepEqual(body.guides, []);
  });
});

test("GET /api/search blocks SSNs and personal details", async () => {
  await withServer(buildTestApp(), async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/search?q=123-45-6789`);
    assert.equal(res.status, 400);
    const body = (await res.json()) as { code: string };
    assert.equal(body.code, "PERSONAL_DETAILS_BLOCKED");
  });
});

test("GET /api/search returns 503 when database is unconfigured", async () => {
  await withServer(buildTestApp({ configured: false }), async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/search?q=eitc`);
    assert.equal(res.status, 503);
    const body = (await res.json()) as { code: string };
    assert.equal(body.code, "DATABASE_UNAVAILABLE");
  });
});

test("GET /api/search returns aggregated matches from PostgreSQL", async () => {
  let callIndex = 0;
  const app = buildTestApp({
    queryImpl: async () => {
      callIndex += 1;
      if (callIndex === 1) {
        return { rows: [{ slug: "eitc-guide", title: "EITC", topicArea: "credits", taxYear: 2026, summary: "Earned Income Tax Credit" }] };
      }
      return { rows: [] };
    },
  });

  await withServer(app, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/search?q=eitc`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { query: string; total: number; guides: Array<{ slug: string }> };
    assert.equal(body.query, "eitc");
    assert.equal(body.total, 1);
    assert.equal(body.guides[0]?.slug, "eitc-guide");
  });
});
