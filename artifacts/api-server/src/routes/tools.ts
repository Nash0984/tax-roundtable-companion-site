import { Router, type IRouter, type Request, type Response } from "express";

const VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{17}$/;

export interface VinDecodeResult {
  vin: string;
  make: string;
  model: string;
  modelYear: string;
  plantCountry: string;
  plantCity: string;
  plantState: string;
  isUsAssembled: boolean;
}

export interface ToolsRouterDeps {
  fetchImpl?: typeof fetch;
}

const vinCache = new Map<string, { expiresAt: number; data: VinDecodeResult }>();

export function createToolsRouter(deps: ToolsRouterDeps = {}): IRouter {
  const router: IRouter = Router();
  const fetchFn = deps.fetchImpl ?? fetch;

  // POST, so that the VIN is never part of a web address that a server log keeps.
  router.post("/tools/vin-decode", async (req: Request, res: Response) => {
    const vin = String((req.body as { vin?: unknown } | undefined)?.vin ?? "")
      .trim()
      .toUpperCase();

    if (!VIN_PATTERN.test(vin)) {
      res.status(400).json({
        error: "Enter a valid 17-character VIN (letters I, O, and Q are not used in VINs).",
        code: "INVALID_VIN",
      });
      return;
    }

    const cached = vinCache.get(vin);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.data);
      return;
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      const response = await fetchFn(
        `https://vpic.nhtsa.dot.gov/api/vehicles/decodevinvalues/${encodeURIComponent(vin)}?format=json`,
        {
          headers: { Accept: "application/json" },
          signal: controller.signal,
        },
      );
      clearTimeout(timer);

      if (!response.ok) {
        res.status(502).json({
          error: "NHTSA vPIC VIN Decoder returned an upstream error.",
          code: "UPSTREAM_ERROR",
        });
        return;
      }

      const payload = (await response.json()) as {
        Results?: Array<Record<string, string | undefined>>;
      };
      const row = payload.Results?.[0] ?? {};
      const plantCountry = (row["PlantCountry"] ?? "").trim();
      const isUsAssembled = plantCountry.toUpperCase().includes("UNITED STATES");

      const data: VinDecodeResult = {
        vin,
        make: (row["Make"] ?? "").trim(),
        model: (row["Model"] ?? "").trim(),
        modelYear: (row["ModelYear"] ?? "").trim(),
        plantCountry,
        plantCity: (row["PlantCity"] ?? "").trim(),
        plantState: (row["PlantState"] ?? "").trim(),
        isUsAssembled,
      };

      vinCache.set(vin, {
        expiresAt: Date.now() + 24 * 60 * 60 * 1000,
        data,
      });

      res.setHeader("Cache-Control", "public, max-age=3600");
      res.json(data);
    } catch (err) {
      req.log?.error({ err, vinPrefix: vin.slice(0, 3) }, "VIN decode failed");
      res.status(502).json({
        error: "Unable to reach the NHTSA vPIC VIN Decoder right now.",
        code: "UPSTREAM_UNAVAILABLE",
      });
    }
  });

  return router;
}

export default createToolsRouter();
