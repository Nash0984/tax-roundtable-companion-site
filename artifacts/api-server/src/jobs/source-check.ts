// The nightly Cloud Run job: node dist/jobs/source-check.mjs
import { closeNeonPool, getNeonPool } from "@workspace/db/neon";
import { runSourceCheck } from "../lib/source-check";

try {
  console.log(JSON.stringify({ job: "source-check", ...(await runSourceCheck(getNeonPool())) }));
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await closeNeonPool();
}
