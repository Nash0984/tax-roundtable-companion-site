import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import { createToolsRouter } from "./tools";

function buildApp(fetchImpl: typeof fetch) {
  const app = express();
  app.use(express.json());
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

const decode = (baseUrl: string, vin: string) =>
  fetch(`${baseUrl}/api/tools/vin-decode`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ vin }),
  });

test("takes no VIN in the web address, where a request log would keep it", async () => {
  const app = buildApp(async () => new Response("{}"));
  await withServer(app, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/tools/vin-decode/1FTFW1E50NFA00001`);
    assert.equal(res.status, 404);
  });
});

test("POST /api/tools/vin-decode rejects invalid VINs", async () => {
  const app = buildApp(async () => new Response("{}"));
  await withServer(app, async (baseUrl) => {
    const res = await decode(baseUrl, "SHORT");
    assert.equal(res.status, 400);
    const body = (await res.json()) as { code: string };
    assert.equal(body.code, "INVALID_VIN");
  });
});

test("POST /api/tools/vin-decode returns U.S. assembly flag from NHTSA", async () => {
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
    const res = await decode(baseUrl, "1FTFW1E50NFA00001");
    assert.equal(res.status, 200);
    const body = (await res.json()) as { isUsAssembled: boolean; make: string };
    assert.equal(body.isUsAssembled, true);
    assert.equal(body.make, "FORD");
  });
});

test("POST /api/tools/vin-decode says no for a vehicle assembled elsewhere, or with no plant listed", async () => {
  const countries: Record<string, string> = {
    "5YJ3E1EA7JF000001": "SOUTH KOREA",
    "5YJ3E1EA7JF000002": "UNITED KINGDOM (UK)",
    "5YJ3E1EA7JF000003": "",
  };
  const app = buildApp(async (input) => {
    const vin = Object.keys(countries).find((key) => String(input).includes(key))!;
    return new Response(JSON.stringify({ Results: [{ Make: "X", PlantCountry: countries[vin] }] }));
  });
  await withServer(app, async (baseUrl) => {
    for (const vin of Object.keys(countries)) {
      const res = await decode(baseUrl, vin);
      assert.equal(((await res.json()) as { isUsAssembled: boolean }).isUsAssembled, false, countries[vin]);
    }
  });
});
