import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const defaultChromePaths = [
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
];

function resolveExecutablePath() {
  const configured = process.env["PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH"]?.trim();
  if (configured) return configured;
  for (const candidate of defaultChromePaths) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return undefined;
}

async function waitForHealthz(baseUrl, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  let lastError = "no response";
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/api/healthz`);
      if (res.status === 200) return;
      lastError = `HTTP ${res.status}`;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error(`Server did not become healthy at ${baseUrl}/api/healthz (${lastError})`);
}

async function stopChild(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  child.kill("SIGTERM");
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill("SIGKILL");
      }
      resolve();
    }, 5_000);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

async function main() {
  const externalBaseUrl = process.env["SMOKE_BASE_URL"]?.trim().replace(/\/$/, "");
  const port = Number(process.env["SMOKE_PORT"] || 18080);
  const baseUrl = externalBaseUrl || `http://127.0.0.1:${port}`;
  const origin = new URL(baseUrl).origin;

  let serverChild = null;
  let serverLogs = "";
  let browser = null;

  try {
    if (!externalBaseUrl) {
      const databaseUrl = process.env["DATABASE_URL"]?.trim() || process.env["NEON_DATABASE_URL"]?.trim();
      if (!databaseUrl) {
        throw new Error(
          "Set DATABASE_URL (or SMOKE_BASE_URL to test an already-running server) before running smoke:browser.",
        );
      }

      const serverEntry = path.join(repoRoot, "artifacts/api-server/dist/index.mjs");
      const staticDir = path.join(repoRoot, "artifacts/tax-roundtable/dist/public");
      const dbDir = path.join(repoRoot, "lib/db");

      serverChild = spawn(process.execPath, [serverEntry], {
        cwd: repoRoot,
        env: {
          ...process.env,
          NODE_ENV: "test",
          PORT: String(port),
          APPLY_DB_UPDATES: "true",
          STATIC_PUBLIC_DIR: staticDir,
          DB_DIR: dbDir,
          DATABASE_URL: databaseUrl,
        },
        stdio: ["ignore", "pipe", "pipe"],
      });

      serverChild.stdout.on("data", (chunk) => {
        serverLogs += chunk.toString();
      });
      serverChild.stderr.on("data", (chunk) => {
        serverLogs += chunk.toString();
      });

      await waitForHealthz(baseUrl);
    }

    const securityRes = await fetch(`${baseUrl}/.well-known/security.txt`);
    assert.equal(securityRes.status, 200, "/.well-known/security.txt must return HTTP 200");
    const securityBody = await securityRes.text();
    assert.match(securityBody, /^Contact: https:\/\//m, "security.txt missing HTTPS Contact");
    assert.match(securityBody, /^Policy: https:\/\//m, "security.txt missing HTTPS Policy");
    console.log("PASS /.well-known/security.txt");

    const executablePath = resolveExecutablePath();
    browser = await chromium.launch({
      headless: true,
      ...(executablePath ? { executablePath } : {}),
    });

    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();

    const pageErrors = [];
    const consoleErrors = [];
    const failedResponses = [];

    page.on("pageerror", (err) => {
      pageErrors.push(err.message);
    });
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });
    page.on("response", (res) => {
      if (res.status() >= 400 && res.url().startsWith(origin)) {
        failedResponses.push(`${res.status()} ${res.url()}`);
      }
    });

    async function openRoute(route) {
      const response = await page.goto(`${baseUrl}${route}`, {
        waitUntil: "domcontentloaded",
        timeout: 30_000,
      });
      assert.ok(response, `No response for ${route}`);
      assert.equal(response.status(), 200, `${route} returned HTTP ${response.status()}`);
      const h1 = page.locator("h1").first();
      await h1.waitFor({ state: "visible", timeout: 20_000 });
      const heading = (await h1.innerText()).trim();
      assert.ok(heading.length > 0, `${route} rendered an empty h1`);
      return heading;
    }

    // Home route
    const homeHeading = await openRoute("/");
    await page.locator("search").first().waitFor({ state: "visible", timeout: 15_000 });
    const homeGuideLink = page.locator('a[href^="/guides/"]').first();
    await homeGuideLink.waitFor({ state: "visible", timeout: 15_000 });
    console.log(`PASS / (h1: "${homeHeading}")`);

    // Guides index route
    const guidesHeading = await openRoute("/guides/");
    const guidesLink = page.locator('main a[href^="/guides/"]').first();
    await guidesLink.waitFor({ state: "visible", timeout: 15_000 });
    console.log(`PASS /guides/ (h1: "${guidesHeading}")`);

    // Tools interactive tab switching
    const toolsHeading = await openRoute("/tools/");
    await page.locator('[role="tablist"]').first().waitFor({ state: "visible", timeout: 15_000 });
    const sptTab = page.locator("#tool-tab-spt");
    await sptTab.waitFor({ state: "visible", timeout: 15_000 });
    await sptTab.click();
    assert.equal(await sptTab.getAttribute("aria-selected"), "true", "SPT tab should be selected");
    assert.equal(new URL(page.url()).searchParams.get("tab"), "spt", "URL should sync tab=spt");
    console.log(`PASS /tools/ (h1: "${toolsHeading}", tab switch -> spt)`);

    // Assistant route
    const assistantHeading = await openRoute("/assistant/");
    await page.locator("textarea").first().waitFor({ state: "visible", timeout: 15_000 });
    console.log(`PASS /assistant/ (h1: "${assistantHeading}")`);

    // Mobile companion info route
    const mobileHeading = await openRoute("/mobile/");
    console.log(`PASS /mobile/ (h1: "${mobileHeading}")`);

    await context.close();

    assert.deepEqual(pageErrors, [], `Uncaught page errors: ${pageErrors.join(" | ")}`);
    assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join(" | ")}`);
    assert.deepEqual(
      failedResponses,
      [],
      `Unexpected HTTP >= 400 same-origin responses: ${failedResponses.join(" | ")}`,
    );

    console.log("All browser smoke checks passed with zero errors.");
  } catch (err) {
    if (serverLogs) {
      console.error("--- Server logs ---");
      console.error(serverLogs.slice(-4000));
    }
    throw err;
  } finally {
    if (browser) await browser.close();
    if (serverChild) await stopChild(serverChild);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
