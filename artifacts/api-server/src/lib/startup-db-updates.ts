import { getNeonPool, isNeonConfigured } from "@workspace/db/neon";
import { applyDbUpdates } from "@workspace/db/updates";
import { logger } from "./logger";

const RETRY_MS = 60_000;

export type StartupUpdateOutcome = "off" | "unconfigured" | "unreachable" | "updated";

/**
 * Runs pending database updates before the server listens. Throws when an
 * update fails, so the new Cloud Run revision never starts and the old one keeps
 * serving. An unreachable database does not throw: the server starts, answers
 * 503, and tries again every minute.
 */
export async function updateDatabaseOnStartup(dir: string): Promise<StartupUpdateOutcome> {
  if (process.env.APPLY_DB_UPDATES !== "true") return "off";
  if (!isNeonConfigured()) {
    logger.error("Database updates not applied: DATABASE_URL is not configured");
    return "unconfigured";
  }

  let client;
  try {
    client = await getNeonPool().connect();
  } catch (err) {
    logger.error({ err }, "Database updates not applied: database unreachable, will retry");
    setTimeout(() => {
      updateDatabaseOnStartup(dir).catch((retryErr) => {
        logger.error({ err: retryErr }, "Database update failed and was rolled back");
      });
    }, RETRY_MS).unref();
    return "unreachable";
  }

  try {
    const result = await applyDbUpdates(client, { dir });
    logger.info(result, "Database is up to date");
    return "updated";
  } finally {
    client.release();
  }
}
