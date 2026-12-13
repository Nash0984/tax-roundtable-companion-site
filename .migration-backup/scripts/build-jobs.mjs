// Bundles the automation jobs into dist/jobs/run-job.mjs. Packages stay in node_modules
// (the Docker image installs them), so Firestore's and Google APIs' files load normally.
import { build } from "esbuild";

await build({
  entryPoints: ["src/automation/run-job.ts"],
  outfile: "dist/jobs/run-job.mjs",
  bundle: true,
  platform: "node",
  target: "node24",
  format: "esm",
  packages: "external",
  tsconfig: "tsconfig.json",
  logLevel: "warning",
});
console.log("Automation jobs built: dist/jobs/run-job.mjs");
