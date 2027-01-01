import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TEST_DIR, "../../..");
const SELF_RELATIVE_PATH = "artifacts/api-server/src/platform-portability.test.ts";

const IGNORED_DIRS = new Set([
  ".agents",
  ".expo",
  ".git",
  ".next",
  ".venv",
  "__pycache__",
  "android",
  "attached_assets",
  "dist",
  "ios",
  "node_modules",
  "static-build",
]);

const IGNORED_FILES = new Set([
  ".dockerignore",
  ".gitignore",
  "bun.lock",
  "package-lock.json",
  "pnpm-lock.yaml",
  "uv.lock",
]);

const TEXT_EXTENSIONS = new Set([
  ".cjs",
  ".css",
  ".html",
  ".js",
  ".json",
  ".jsx",
  ".md",
  ".mjs",
  ".py",
  ".scss",
  ".sh",
  ".sql",
  ".toml",
  ".ts",
  ".tsx",
  ".txt",
  ".yaml",
  ".yml",
]);

const NAMED_TEXT_FILES = new Set([
  ".env.example",
  ".npmrc",
  ".nvmrc",
  "Dockerfile",
  "Makefile",
]);

const FORBIDDEN_PATTERNS: Array<{ label: string; pattern: RegExp }> = [
  { label: "REPL_ID", pattern: /\bREPL_ID\b/ },
  { label: "EXPO_PUBLIC_REPL_ID", pattern: /\bEXPO_PUBLIC_REPL_ID\b/ },
  { label: "REPLIT_* env var", pattern: /\bREPLIT_[A-Z0-9_]+\b/ },
  { label: "@replit/ package", pattern: /@replit\//i },
  { label: "Replit reference", pattern: /\breplit\b/i },
];

function isScannableFile(fileName: string): boolean {
  if (IGNORED_FILES.has(fileName)) return false;
  if (NAMED_TEXT_FILES.has(fileName)) return true;
  return TEXT_EXTENSIONS.has(path.extname(fileName).toLowerCase());
}

function collectFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) continue;
      collectFiles(fullPath, out);
      continue;
    }
    if (!entry.isFile() || !isScannableFile(entry.name)) continue;
    const relativePath = path.relative(REPO_ROOT, fullPath).split(path.sep).join("/");
    if (relativePath === SELF_RELATIVE_PATH) continue;
    out.push(fullPath);
  }
  return out;
}

describe("platform portability", () => {
  it("contains no Replit runtime, config, or script references", () => {
    const violations: string[] = [];

    for (const filePath of collectFiles(REPO_ROOT)) {
      const content = fs.readFileSync(filePath, "utf8");
      const lines = content.split(/\r?\n/);
      const relativePath = path.relative(REPO_ROOT, filePath).split(path.sep).join("/");

      for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index] ?? "";
        for (const { label, pattern } of FORBIDDEN_PATTERNS) {
          if (pattern.test(line)) {
            violations.push(`${relativePath}:${index + 1} (${label})`);
            break;
          }
        }
      }
    }

    assert.deepEqual(
      violations,
      [],
      `Found platform-specific Replit references:\n${violations.join("\n")}`,
    );
  });

  it("does not ship root Replit project files", () => {
    for (const fileName of [".replit", "replit.md", ".replitignore"]) {
      assert.equal(
        fs.existsSync(path.join(REPO_ROOT, fileName)),
        false,
        `Unexpected root file: ${fileName}`,
      );
    }
  });

  it("enforces engine-strict=true in .npmrc", () => {
    const npmrc = fs.readFileSync(path.join(REPO_ROOT, ".npmrc"), "utf8");
    assert.match(npmrc, /^engine-strict=true$/m);
  });
});
