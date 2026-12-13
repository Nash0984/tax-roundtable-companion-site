import { Router, type IRouter } from "express";
import { getNeonPool, isNeonConfigured } from "@workspace/db/neon";

const router: IRouter = Router();

router.get("/healthz", async (_req, res) => {
  if (!isNeonConfigured()) {
    res.json({ status: "ok", database: "unconfigured" });
    return;
  }

  try {
    const pool = getNeonPool();
    await pool.query("SELECT 1");
    res.json({ status: "ok", database: "connected" });
  } catch {
    res.status(503).json({ status: "degraded", database: "error" });
  }
});

export default router;
