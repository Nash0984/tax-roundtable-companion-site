import { Router, type IRouter } from "express";
import { getNeonPool, isNeonConfigured } from "@workspace/db/neon";

const router: IRouter = Router();

router.get("/healthz", async (req, res) => {
  if (!isNeonConfigured()) {
    req.log.error(
      { dependency: "neon_database", reason: "not_configured" },
      "Readiness check failed",
    );
    res.status(503).json({ status: "degraded", database: "unconfigured" });
    return;
  }

  try {
    const pool = getNeonPool();
    await pool.query("SELECT 1");
    res.json({ status: "ok", database: "connected" });
  } catch (err) {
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
      { dependency: "neon_database", errorCode },
      "Readiness check failed",
    );
    res.status(503).json({ status: "degraded", database: "error" });
  }
});

export default router;
