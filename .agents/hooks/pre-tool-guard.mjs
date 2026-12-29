import fs from "node:fs";

function readStdin() {
  try {
    return fs.readFileSync(0, "utf8");
  } catch {
    return "";
  }
}

function respond(payload) {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

const NPM_OR_YARN_PATTERN =
  /(?:^|[;&|]\s*)(?:npm\s+(?:i|install|ci|add|update)\b|yarn(?:\s|$))/i;

const GIT_PUSH_PATTERN =
  /(?:^|[;&|]\s*)git(?:\s+(?:-[A-Za-z](?:\s+\S+)?|--[A-Za-z0-9-]+(?:=\S+)?))*\s+push\b/i;

const GCLOUD_CMD_PREFIX =
  /(?:^|[;&|]\s*)gcloud\b/i;

const GCLOUD_READ_ONLY_HELP =
  /(?:^|[;&|]\s*)gcloud\s+help\b/i;

const GCLOUD_MUTATION_PATTERN =
  /\b(?:delete|destroy|set-iam-policy|add-iam-policy-binding|remove-iam-policy-binding|services\s+enable|sql\s+instances\s+patch|run\s+services\s+update|run\s+services\s+update-traffic|run\s+deploy|builds\s+triggers\s+update|builds\s+triggers\s+delete|billing)\b/i;

function main() {
  const raw = readStdin().trim();
  if (!raw) {
    respond({});
    return;
  }

  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    respond({});
    return;
  }

  const command = String(input?.toolCall?.args?.CommandLine ?? "");
  if (!command) {
    respond({});
    return;
  }

  // Enforce pnpm-only policy (package.json preinstall rejects npm and yarn).
  if (NPM_OR_YARN_PATTERN.test(command)) {
    respond({
      decision: "deny",
      reason:
        "Use pnpm only. This repository rejects npm and yarn via package.json preinstall.",
    });
    return;
  }

  // Warn before any git push because merging/pushing to main triggers live Cloud Build auto-deploy.
  if (GIT_PUSH_PATTERN.test(command)) {
    respond({
      decision: "force_ask",
      reason:
        "Pushing or merging to main automatically deploys to live production Cloud Run (https://tax-roundtable.cloud.run) via Cloud Build trigger rmgpgab-tax-roundtable-us-east1-Nash0984-tax-roundtable-compoqt. Confirm explicit owner approval before pushing.",
    });
    return;
  }

  // Warn before mutating/destructive gcloud commands against the single live prod project.
  if (
    GCLOUD_CMD_PREFIX.test(command) &&
    !GCLOUD_READ_ONLY_HELP.test(command) &&
    GCLOUD_MUTATION_PATTERN.test(command)
  ) {
    respond({
      decision: "force_ask",
      reason:
        "tax-roundtable-prod is the single live production environment with no staging copy. Confirm explicit owner approval before running mutating or destructive gcloud commands.",
    });
    return;
  }

  respond({});
}

main();
