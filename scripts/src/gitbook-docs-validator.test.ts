import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  loadSchema,
  OFFICIAL_GITBOOK_SCHEMA_URL,
  validateGitBookDocsFile,
  validateGitBookDocsObject,
} from "./gitbook-docs-validator.js";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, "../..");

describe("GitBook docs configuration validator", () => {
  let officialSchema: Record<string, unknown>;
  let tempDir: string;

  before(async () => {
    officialSchema = await loadSchema(OFFICIAL_GITBOOK_SCHEMA_URL);
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "gitbook-validator-test-"));
    fs.mkdirSync(path.join(tempDir, "docs", "alpha"), { recursive: true });
    fs.mkdirSync(path.join(tempDir, "docs", "beta"), { recursive: true });
    fs.mkdirSync(path.join(tempDir, "spec"), { recursive: true });
    fs.writeFileSync(
      path.join(tempDir, "docs", "not-a-dir.md"),
      "# Placeholder\n",
    );
    fs.writeFileSync(
      path.join(tempDir, "spec", "openapi.yaml"),
      "openapi: 3.1.0\ninfo:\n  title: Test API\n  version: 1.0.0\npaths: {}\n",
    );
    fs.writeFileSync(
      path.join(tempDir, "spec", "broken.yaml"),
      "openapi: [unterminated\n",
    );
    fs.writeFileSync(
      path.join(tempDir, "spec", "not-openapi.yaml"),
      "title: Missing version header\n",
    );
  });

  after(() => {
    if (tempDir && fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  function runObjectCheck(config: unknown) {
    return validateGitBookDocsObject({
      config,
      configPath: path.join(tempDir, "gitbook-docs.yaml"),
      repoRoot: tempDir,
      schema: officialSchema,
      schemaSource: OFFICIAL_GITBOOK_SCHEMA_URL,
    });
  }

  it("validates the repository's live gitbook-docs.yaml against the official Draft 2020-12 schema", async () => {
    const result = await validateGitBookDocsFile({
      configPath: path.join(repoRoot, "gitbook-docs.yaml"),
      repoRoot,
      schema: officialSchema,
      schemaSource: OFFICIAL_GITBOOK_SCHEMA_URL,
    });

    assert.equal(
      result.valid,
      true,
      `Expected repository gitbook-docs.yaml to be valid, got: ${JSON.stringify(result.issues)}`,
    );
    assert.equal(result.summary.sections, 2);
    assert.equal(result.summary.spaces, 3);
    assert.equal(result.summary.openapiSpecs, 1);
  });

  it("accepts a valid flat site without sections and with a remote OpenAPI URL", () => {
    const result = runObjectCheck({
      $schema: OFFICIAL_GITBOOK_SCHEMA_URL,
      version: 1,
      site: {
        title: "Flat Docs",
        structure: [
          {
            type: "space",
            key: "space-alpha",
            title: "Alpha",
            path: "alpha",
            default: true,
            content: { directory: "./docs/alpha" },
          },
          {
            type: "space",
            key: "space-beta",
            title: "Beta",
            path: "beta",
            content: { directory: "./docs/beta" },
          },
        ],
      },
      openapi: {
        "local-api": "./spec/openapi.yaml",
        "remote-api": "https://api.example.com/openapi.json",
      },
    });

    assert.equal(result.valid, true, JSON.stringify(result.issues));
  });

  it("catches Draft 2020-12 schema violations", () => {
    const result = runObjectCheck({
      version: 2,
      site: {
        title: "",
        unexpectedProperty: true,
        structure: [],
      },
      openapi: {
        "Invalid Slug!": "./spec/openapi.yaml",
      },
    });

    assert.equal(result.valid, false);
    const schemaIssues = result.issues.filter((i) => i.category === "schema");
    assert.ok(
      schemaIssues.length >= 3,
      `Expected multiple schema issues, got: ${JSON.stringify(schemaIssues)}`,
    );
  });

  it("catches missing content.directory, non-directory paths, and parent traversal", () => {
    const result = runObjectCheck({
      version: 1,
      site: {
        title: "Broken Dirs",
        structure: [
          {
            type: "space",
            key: "space-missing",
            title: "Missing",
            path: "missing",
            default: true,
            content: { directory: "./docs/does-not-exist" },
          },
          {
            type: "space",
            key: "space-file",
            title: "File",
            path: "file",
            content: { directory: "./docs/not-a-dir.md" },
          },
          {
            type: "space",
            key: "space-escape",
            title: "Escape",
            path: "escape",
            content: { directory: "../outside" },
          },
        ],
      },
    });

    assert.equal(result.valid, false);
    const fsIssues = result.issues.filter((i) => i.category === "filesystem");
    assert.equal(fsIssues.length, 3);
    assert.match(fsIssues[0].message, /does not exist/i);
    assert.match(fsIssues[1].message, /not a directory/i);
    assert.match(fsIssues[2].message, /Parent-directory traversal/i);
  });

  it("catches missing, malformed, and non-OpenAPI local openapi files", () => {
    const result = runObjectCheck({
      version: 1,
      site: {
        title: "Broken OpenAPI",
        structure: [
          {
            type: "space",
            key: "space-alpha",
            title: "Alpha",
            path: "alpha",
            default: true,
            content: { directory: "./docs/alpha" },
          },
        ],
      },
      openapi: {
        missing: "./spec/missing.yaml",
        broken: "./spec/broken.yaml",
        "not-openapi": "./spec/not-openapi.yaml",
      },
    });

    assert.equal(result.valid, false);
    const apiIssues = result.issues.filter((i) => i.category === "openapi");
    assert.equal(apiIssues.length, 3);
    assert.match(apiIssues[0].message, /does not exist/i);
    assert.match(apiIssues[1].message, /failed to parse/i);
    assert.match(apiIssues[2].message, /openapi.*swagger/i);
  });

  it("catches duplicate keys and duplicate paths", () => {
    const result = runObjectCheck({
      version: 1,
      site: {
        title: "Duplicates",
        structure: [
          {
            type: "section",
            key: "dup-key",
            title: "Section One",
            path: "same-section-path",
            default: true,
            children: [
              {
                type: "space",
                key: "dup-key",
                title: "Space One",
                path: "dup-space-path",
                default: true,
                content: { directory: "./docs/alpha" },
              },
              {
                type: "space",
                key: "space-two",
                title: "Space Two",
                path: "dup-space-path",
                content: { directory: "./docs/beta" },
              },
            ],
          },
          {
            type: "section",
            key: "section-two",
            title: "Section Two",
            path: "same-section-path",
            children: [
              {
                type: "space",
                key: "space-three",
                title: "Space Three",
                path: "dup-space-path",
                default: true,
                content: { directory: "./docs/beta" },
              },
            ],
          },
        ],
      },
    });

    assert.equal(result.valid, false);
    assert.ok(
      result.issues.some((i) => /Duplicate key "dup-key"/.test(i.message)),
    );
    assert.ok(
      result.issues.some((i) =>
        /Duplicate section path "same-section-path"/.test(i.message),
      ),
    );
    assert.ok(
      result.issues.some((i) =>
        /Duplicate space path "dup-space-path"/.test(i.message),
      ),
    );
  });

  it("enforces exactly one default space per section and one default section", () => {
    const noDefaults = runObjectCheck({
      version: 1,
      site: {
        title: "No Defaults",
        structure: [
          {
            type: "section",
            key: "section-one",
            title: "Section One",
            path: "one",
            children: [
              {
                type: "space",
                key: "space-one",
                title: "Space One",
                path: "alpha",
                content: { directory: "./docs/alpha" },
              },
            ],
          },
        ],
      },
    });

    assert.equal(noDefaults.valid, false);
    assert.ok(
      noDefaults.issues.some((i) =>
        /must mark exactly one child space as default: true \(found 0\)/.test(
          i.message,
        ),
      ),
    );
    assert.ok(
      noDefaults.issues.some((i) =>
        /must mark exactly one section as default: true \(found 0\)/.test(
          i.message,
        ),
      ),
    );

    const multipleDefaults = runObjectCheck({
      version: 1,
      site: {
        title: "Multiple Defaults",
        structure: [
          {
            type: "space",
            key: "space-one",
            title: "Space One",
            path: "alpha",
            default: true,
            content: { directory: "./docs/alpha" },
          },
          {
            type: "space",
            key: "space-two",
            title: "Space Two",
            path: "beta",
            default: true,
            content: { directory: "./docs/beta" },
          },
        ],
      },
    });

    assert.equal(multipleDefaults.valid, false);
    assert.ok(
      multipleDefaults.issues.some((i) =>
        /must mark exactly one top-level space as default: true \(found 2/.test(
          i.message,
        ),
      ),
    );
  });

  it("catches mixing top-level spaces with sections and mismatched directory languages", () => {
    const result = runObjectCheck({
      version: 1,
      site: {
        title: "Mixed Structure",
        structure: [
          {
            type: "section",
            key: "section-one",
            title: "Section One",
            path: "one",
            default: true,
            children: [
              {
                type: "space",
                key: "space-en",
                title: "English",
                path: "en",
                default: true,
                content: { directory: "./docs/alpha", language: "en" },
              },
              {
                type: "space",
                key: "space-es",
                title: "Spanish",
                path: "es",
                content: { directory: "./docs/alpha", language: "es" },
              },
            ],
          },
          {
            type: "space",
            key: "stray-space",
            title: "Stray",
            path: "stray",
            content: { directory: "./docs/beta" },
          },
        ],
      },
    });

    assert.equal(result.valid, false);
    assert.ok(
      result.issues.some((i) => /cannot be mixed with sections/.test(i.message)),
    );
    assert.ok(
      result.issues.some((i) =>
        /must declare the same content\.language/.test(i.message),
      ),
    );
  });
});
