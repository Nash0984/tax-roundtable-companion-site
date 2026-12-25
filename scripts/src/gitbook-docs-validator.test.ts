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
// A stored copy, so these tests give the same result with or without the network.
const STORED_SCHEMA = path.join(scriptDir, "test-data", "gitbook-docs.schema.yaml");

describe("GitBook docs configuration validator", () => {
  let officialSchema: Record<string, unknown>;
  let tempDir: string;

  before(async () => {
    officialSchema = await loadSchema(STORED_SCHEMA);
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
    assert.equal(result.summary.sections, 3);
    assert.equal(result.summary.spaces, 4);
    assert.equal(result.summary.openapiSpecs, 1);
    assert.equal(result.summary.summaryFiles, 4);
    assert.equal(result.summary.markdownPages, 13);
    assert.ok(
      result.summary.relativeLinks >= 9,
      `Expected repository docs to contain relative links, got ${result.summary.relativeLinks}`,
    );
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

  it("validates SUMMARY.md entries and relative Markdown links including assets, anchors, reference links, and code blocks", () => {
    const spaceOne = path.join(tempDir, "docs", "valid-one");
    const spaceTwo = path.join(tempDir, "docs", "valid-two");
    fs.mkdirSync(path.join(spaceOne, "guides"), { recursive: true });
    fs.mkdirSync(path.join(spaceOne, ".gitbook", "assets"), {
      recursive: true,
    });
    fs.mkdirSync(spaceTwo, { recursive: true });

    fs.writeFileSync(
      path.join(spaceOne, ".gitbook", "assets", "diagram.png"),
      "png-bytes",
    );
    fs.writeFileSync(
      path.join(spaceOne, "guides", "README.md"),
      "# Guides Index\n",
    );
    fs.writeFileSync(
      path.join(spaceOne, "guides", "getting started.md"),
      "# Getting Started\n\nSee [Overview](../README.md#intro).\n",
    );
    fs.writeFileSync(
      path.join(spaceTwo, "reference.md"),
      "# Cross-Space Reference\n",
    );
    fs.writeFileSync(
      path.join(spaceOne, "SUMMARY.md"),
      [
        "# Table of contents",
        "",
        "* [Overview](README.md)",
        "* [Guides](guides/README.md)",
        "  * [Getting Started](guides/getting%20started.md)",
        "* [GitBook Docs](https://docs.gitbook.com)",
      ].join("\n"),
    );
    fs.writeFileSync(
      path.join(spaceOne, "README.md"),
      [
        "# Overview",
        "",
        "Read [Getting Started](guides/getting%20started.md#top),",
        "[Guides Folder](guides/),",
        "[Cross Space](../valid-two/reference.md),",
        "[Ref Link][ref-doc], and [In-Page](#overview).",
        "",
        "![Diagram](.gitbook/assets/diagram.png)",
        '<figure><img src=".gitbook/assets/diagram.png" alt="Diagram"></figure>',
        "<!-- <img src=\"./ignored-comment.png\"> -->",
        "",
        "Inline code `[not a link](missing-inline.md)` is ignored.",
        "",
        "```markdown",
        "[Not a real link](missing-fenced.md)",
        "![Not a real image](./missing-fenced.png)",
        "```",
        "",
        "[ref-doc]: guides/README.md",
      ].join("\n"),
    );

    const result = runObjectCheck({
      version: 1,
      site: {
        title: "Valid Content",
        structure: [
          {
            type: "space",
            key: "space-valid-one",
            title: "Valid One",
            path: "valid-one",
            default: true,
            content: { directory: "./docs/valid-one" },
          },
          {
            type: "space",
            key: "space-valid-two",
            title: "Valid Two",
            path: "valid-two",
            content: { directory: "./docs/valid-two" },
          },
        ],
      },
    });

    assert.equal(result.valid, true, JSON.stringify(result.issues));
    assert.equal(result.summary.summaryFiles, 1);
    assert.equal(result.summary.markdownPages, 4);
    assert.equal(result.summary.relativeLinks, 7);
  });

  it("catches missing, non-Markdown, escaping, and anchor-only SUMMARY.md entries", () => {
    const brokenSummarySpace = path.join(tempDir, "docs", "broken-summary");
    fs.mkdirSync(path.join(brokenSummarySpace, "assets"), { recursive: true });
    fs.writeFileSync(path.join(brokenSummarySpace, "README.md"), "# Home\n");
    fs.writeFileSync(
      path.join(brokenSummarySpace, "assets", "logo.png"),
      "png-bytes",
    );
    fs.writeFileSync(
      path.join(brokenSummarySpace, "SUMMARY.md"),
      [
        "# Table of contents",
        "",
        "* [Home](README.md)",
        "* [Missing Page](renamed-or-deleted.md)",
        "* [Image Not Markdown](assets/logo.png)",
        "* [Escapes Space](../alpha/outside.md)",
        "* [Anchor Only](#section-heading)",
      ].join("\n"),
    );

    const result = runObjectCheck({
      version: 1,
      site: {
        title: "Broken Summary",
        structure: [
          {
            type: "space",
            key: "space-broken-summary",
            title: "Broken Summary",
            path: "broken-summary",
            default: true,
            content: { directory: "./docs/broken-summary" },
          },
        ],
      },
    });

    assert.equal(result.valid, false);
    const summaryIssues = result.issues.filter((i) => i.category === "summary");
    assert.equal(
      summaryIssues.length,
      4,
      `Expected 4 summary issues, got: ${JSON.stringify(summaryIssues)}`,
    );
    assert.equal(summaryIssues[0].path, "docs/broken-summary/SUMMARY.md:4");
    assert.match(summaryIssues[0].message, /does not exist on disk/i);
    assert.equal(summaryIssues[1].path, "docs/broken-summary/SUMMARY.md:5");
    assert.match(summaryIssues[1].message, /must point to a Markdown file/i);
    assert.equal(summaryIssues[2].path, "docs/broken-summary/SUMMARY.md:6");
    assert.match(summaryIssues[2].message, /resolves outside space directory/i);
    assert.equal(summaryIssues[3].path, "docs/broken-summary/SUMMARY.md:7");
    assert.match(
      summaryIssues[3].message,
      /does not reference a Markdown file/i,
    );
  });

  it("catches broken relative Markdown links, missing assets, directory links without README.md, and repo-root escapes", () => {
    const brokenLinksSpace = path.join(tempDir, "docs", "broken-links");
    fs.mkdirSync(path.join(brokenLinksSpace, "empty-subdir"), {
      recursive: true,
    });
    fs.writeFileSync(
      path.join(brokenLinksSpace, "SUMMARY.md"),
      "* [Home](README.md)\n",
    );
    fs.writeFileSync(
      path.join(brokenLinksSpace, "README.md"),
      [
        "# Home",
        "",
        "Broken page: [Deleted Guide](deleted-guide.md#details)",
        "Broken image: ![Missing Diagram](./assets/missing-diagram.png)",
        'Broken HTML asset: <img src="./assets/missing-html.png" alt="Missing">',
        "Broken reference link: [Moved Page][moved]",
        "Empty folder link: [Empty Folder](empty-subdir/)",
        "Escapes repo: [Outside](../../../../outside.md)",
        "",
        "[moved]: ./moved-page.md",
      ].join("\n"),
    );

    const result = runObjectCheck({
      version: 1,
      site: {
        title: "Broken Links",
        structure: [
          {
            type: "space",
            key: "space-broken-links",
            title: "Broken Links",
            path: "broken-links",
            default: true,
            content: { directory: "./docs/broken-links" },
          },
        ],
      },
    });

    assert.equal(result.valid, false);
    const linkIssues = result.issues.filter((i) => i.category === "links");
    assert.equal(
      linkIssues.length,
      6,
      `Expected 6 link issues, got: ${JSON.stringify(linkIssues)}`,
    );
    assert.equal(linkIssues[0].path, "docs/broken-links/README.md:3");
    assert.match(linkIssues[0].message, /deleted-guide\.md#details/);
    assert.equal(linkIssues[1].path, "docs/broken-links/README.md:4");
    assert.match(linkIssues[1].message, /missing-diagram\.png/);
    assert.equal(linkIssues[2].path, "docs/broken-links/README.md:5");
    assert.match(linkIssues[2].message, /missing-html\.png/);
    assert.equal(linkIssues[3].path, "docs/broken-links/README.md:7");
    assert.match(linkIssues[3].message, /without a README\.md/i);
    assert.equal(linkIssues[4].path, "docs/broken-links/README.md:8");
    assert.match(
      linkIssues[4].message,
      /resolves outside the repository root/i,
    );
    assert.equal(linkIssues[5].path, "docs/broken-links/README.md:10");
    assert.match(linkIssues[5].message, /moved-page\.md/);
  });
});
