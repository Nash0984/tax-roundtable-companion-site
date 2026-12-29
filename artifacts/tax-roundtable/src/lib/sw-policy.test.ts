import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";
import {
  classifySwRequest,
  IMMUTABLE_STATIC_PREFIX,
  OFFLINE_READONLY_API_PATHS,
  STATIC_SHELL_FILES,
} from "./sw-policy";

describe("service worker request policy", () => {
  it("ignores non-GET requests even on allowlisted paths", () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE", "post"]) {
      assert.equal(classifySwRequest(method, "/api/site/figures"), "ignore");
      assert.equal(classifySwRequest(method, "/figures/"), "ignore");
      assert.equal(classifySwRequest(method, "/assets/app.js"), "ignore");
    }
  });

  it("never intercepts /sw.js itself", () => {
    assert.equal(classifySwRequest("GET", "/sw.js"), "ignore");
  });

  it("allows only read-only reference GET endpoints for offline caching", () => {
    for (const apiPath of OFFLINE_READONLY_API_PATHS) {
      assert.equal(classifySwRequest("GET", apiPath), "readonly-api");
      assert.equal(classifySwRequest("GET", `${apiPath}/`), "readonly-api");
    }

    const ignoredApiPaths = [
      "/api",
      "/api/auth/config",
      "/api/admin/reject-codes",
      "/api/partner-events/mine",
      "/api/site/moderator",
      "/api/assistant/ask/stream",
      "/api/search",
      "/api/errata",
      "/api/tools/vin-decode",
      "/api/healthz",
      "/api/livez",
    ];
    for (const apiPath of ignoredApiPaths) {
      assert.equal(classifySwRequest("GET", apiPath), "ignore", `expected ${apiPath} to be ignored`);
    }
  });

  it("classifies static assets, navigation routes, and non-shell files", () => {
    assert.equal(classifySwRequest("GET", "/assets/index-abc123.js"), "static-asset");
    for (const file of STATIC_SHELL_FILES) {
      assert.equal(classifySwRequest("GET", file), "static-asset");
    }

    for (const route of ["/", "/figures/", "/tools/", "/handouts/you-owe-now-what/", "/mobile/", "/mobile"]) {
      assert.equal(classifySwRequest("GET", route), "navigation");
    }

    assert.equal(classifySwRequest("GET", "/og-image.jpg"), "ignore");
    assert.equal(classifySwRequest("GET", "/robots.txt"), "ignore");
    assert.equal(classifySwRequest("GET", "/sitemap.xml"), "ignore");
  });

  it("keeps public/sw.js aligned with the allowlist and avoids volatile install APIs", () => {
    const swSource = fs.readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8");
    assert.ok(swSource.includes(IMMUTABLE_STATIC_PREFIX));
    for (const apiPath of OFFLINE_READONLY_API_PATHS) {
      assert.ok(swSource.includes(apiPath), `public/sw.js is missing ${apiPath}`);
    }
    for (const file of STATIC_SHELL_FILES) {
      assert.ok(swSource.includes(file), `public/sw.js is missing ${file}`);
    }
    assert.ok(!swSource.includes("navigator.install"));
  });
});
