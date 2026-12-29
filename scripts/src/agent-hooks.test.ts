import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const hookPath = path.resolve(scriptDir, "../../.agents/hooks/pre-tool-guard.mjs");

function runHook(commandLine: string | null) {
  const input =
    commandLine === null
      ? ""
      : JSON.stringify({ toolCall: { args: { CommandLine: commandLine } } });
  const result = spawnSync(process.execPath, [hookPath], {
    input,
    encoding: "utf8",
  });
  assert.equal(result.status, 0, `expected exit 0, got ${result.status}: ${result.stderr}`);
  return JSON.parse(result.stdout.trim()) as { decision?: string; reason?: string };
}

describe("pre-tool-guard safety hook", () => {
  it("denies npm install and yarn commands", () => {
    for (const cmd of [
      "npm install",
      "npm i lodash",
      "npm ci",
      "npm add foo",
      "npm update",
      "yarn add foo",
      "echo ok && yarn",
    ]) {
      const res = runHook(cmd);
      assert.equal(res.decision, "deny", `expected deny for: ${cmd}`);
    }
  });

  it("forces confirmation before git push commands", () => {
    for (const cmd of [
      "git push origin main",
      "git -C /tmp/repo push -u origin chore/test",
      "git status && git push",
    ]) {
      const res = runHook(cmd);
      assert.equal(res.decision, "force_ask", `expected force_ask for: ${cmd}`);
      assert.match(res.reason ?? "", /tax-roundtable\.cloud\.run/);
    }
  });

  it("forces confirmation before mutating or destructive gcloud commands", () => {
    for (const cmd of [
      "gcloud sql instances patch tax-roundtable-db --project=tax-roundtable-prod --quiet",
      "gcloud projects add-iam-policy-binding tax-roundtable-prod --member=user:a@b.com --role=roles/viewer",
      "gcloud projects remove-iam-policy-binding tax-roundtable-prod --member=user:a@b.com --role=roles/editor",
      "gcloud run deploy tax-roundtable --project=tax-roundtable-prod",
      "gcloud run services update tax-roundtable --project=tax-roundtable-prod",
      "gcloud artifacts repositories delete cloud-run-source-deploy --location=northamerica-northeast2",
      "gcloud services enable run.googleapis.com --project=tax-roundtable-prod",
      "gcloud builds triggers delete my-trigger --project=tax-roundtable-prod",
      "gcloud billing projects unlink tax-roundtable-prod",
    ]) {
      const res = runHook(cmd);
      assert.equal(res.decision, "force_ask", `expected force_ask for: ${cmd}`);
      assert.match(res.reason ?? "", /tax-roundtable-prod/);
    }
  });

  it("allows pnpm, safe git commands, read-only gcloud commands, gcloud help, and empty stdin", () => {
    for (const cmd of [
      null,
      "",
      "pnpm test",
      "pnpm run audit:deps",
      'git commit -m "ok"',
      "git status -sb",
      "gcloud run services describe tax-roundtable --project=tax-roundtable-prod --region=us-east1 --quiet",
      "gcloud help sql instances patch",
      "gcloud help run deploy",
      "gcloud logging read 'severity>=ERROR' --project=tax-roundtable-prod --limit=20 --quiet",
    ]) {
      const res = runHook(cmd);
      assert.equal(res.decision, undefined, `expected allow for: ${String(cmd)}`);
    }
  });
});
