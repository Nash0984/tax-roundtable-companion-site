import path from "node:path";
import { fileURLToPath } from "node:url";
import { closeNeonPool } from "@workspace/db/neon";
import app from "./app";
import { logger } from "./lib/logger";
import { updateDatabaseOnStartup } from "./lib/startup-db-updates";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

// The image sets DB_DIR. The default is the repository's lib/db, from src/ or dist/.
const dbDir =
  process.env["DB_DIR"] ??
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../lib/db");

if (process.env["DATABASE_URL"] || process.env["NEON_DATABASE_URL"]) {
  try {
    await updateDatabaseOnStartup(dbDir);
  } catch (err) {
    logger.fatal({ err }, "Database update failed and was rolled back; not starting");
    process.exit(1);
  }
} else {
  logger.warn("DATABASE_URL not set — skipping startup database updates");
}

const server = app.listen(port, "0.0.0.0", (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
});

let shuttingDown = false;
function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, "Shutting down gracefully");

  server.close(async (closeErr) => {
    try {
      await closeNeonPool();
    } catch (poolErr) {
      logger.error({ err: poolErr }, "Error closing Neon pool");
    }
    if (closeErr) {
      logger.error({ err: closeErr }, "Error closing HTTP server");
      process.exit(1);
    }
    process.exit(0);
  });

  setTimeout(() => {
    logger.error("Forced shutdown after timeout");
    process.exit(1);
  }, 10_000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
