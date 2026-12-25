import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import { createToolsRouter } from "./tools";

function buildApp(fetchImpl: typeof fetch) {
  const app = express();
  app.use("/api", createToolsRouter({ fetchImpl }));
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

test("GET /api/tools/vin-decode rejects invalid VINs", async () => {
  const app = buildApp(async () => new Response("{}"));
  await withServer(app, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/tools/vin-decode/SHORT`);
    assert.equal(res.status, 400);
    const body = (await res.json()) as { code: string };
    assert.equal(body.code, "INVALID_VIN");
  });
});

test("GET /api/tools/vin-decode returns U.S. assembly flag from NHTSA", async () => {
  const app = buildApp(async () =>
    new Response(
      JSON.stringify({
        Results: [
          {
            Make: "FORD",
            Model: "F-150",
            ModelYear: "2026",
            PlantCountry: "UNITED STATES (USA)",
            PlantCity: "DEARBORN",
            PlantState: "MICHIGAN",
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    ),
  );
  await withServer(app, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/tools/vin-decode/1FTFW1E50NFA00001`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { isUsAssembled: boolean; make: string };
    assert.equal(body.isUsAssembled, true);
    assert.equal(body.make, "FORD");
  });
});
