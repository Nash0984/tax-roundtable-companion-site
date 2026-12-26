import { Router, type IRouter, type Request, type Response } from "express";
import { getNeonPool, isNeonConfigured } from "@workspace/db/neon";

const router: IRouter = Router();

async function handleReadiness(req: Request, res: Response) {
  if (!isNeonConfigured()) {
    req.log.error(
      { dependency: "neon_database", reason: "not_configured" },
      "Readiness check failed",
    );
    res.status(503).json({ status: "degraded", database: "unconfigured" });
    return;
  }

  const startedAt = Date.now();
  try {
    const pool = getNeonPool();
    await pool.query("SELECT 1");
    const dbLatencyMs = Date.now() - startedAt;
    if (dbLatencyMs > 500) {
      req.log.warn(
        { dependency: "neon_database", dbLatencyMs },
        "Slow database readiness check",
      );
    }
    res.json({
      status: "ok",
      database: "connected",
      dbLatencyMs,
      uptimeSeconds: Math.floor(process.uptime()),
    });
  } catch (err) {
    const dbLatencyMs = Date.now() - startedAt;
    let errorCode: string | undefined;
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      typeof err.code === "string"
    ) {
      errorCode = err.code;
    }
    req.log.error(
      { dependency: "neon_database", errorCode, dbLatencyMs },
      "Readiness check failed",
    );
    res.status(503).json({ status: "degraded", database: "error" });
  }
}

router.get("/livez", (_req, res) => {
  res.json({ status: "ok" });
});
router.get("/healthz", handleReadiness);
router.get("/health", handleReadiness);

export default router;
