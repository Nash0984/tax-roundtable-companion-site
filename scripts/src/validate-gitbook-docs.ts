import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  OFFICIAL_GITBOOK_SCHEMA_URL,
  validateGitBookDocsFile,
} from "./gitbook-docs-validator.js";

function parseArgs(argv: string[]): {
  configPath: string;
  schemaSource: string;
  repoRoot: string;
} {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const defaultRepoRoot = path.resolve(scriptDir, "../..");
  let configPath = path.join(defaultRepoRoot, "gitbook-docs.yaml");
  let schemaSource = OFFICIAL_GITBOOK_SCHEMA_URL;
  let repoRoot = defaultRepoRoot;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--config" && argv[i + 1]) {
      configPath = path.resolve(argv[++i]);
    } else if (arg === "--schema" && argv[i + 1]) {
      schemaSource = argv[++i];
    } else if (arg === "--repo-root" && argv[i + 1]) {
      repoRoot = path.resolve(argv[++i]);
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        [
          "Usage: validate-gitbook-docs [options]",
          "",
          "Options:",
          `  --config <path>     Path to gitbook-docs.yaml (default: ${configPath})`,
          `  --schema <url|path> Schema URL or local file (default: ${OFFICIAL_GITBOOK_SCHEMA_URL})`,
          `  --repo-root <path>  Repository root for leading-slash paths (default: ${defaultRepoRoot})`,
        ].join("\n"),
      );
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${arg}`);
      process.exit(2);
    }
  }

  return { configPath, schemaSource, repoRoot };
}

async function main() {
  const { configPath, schemaSource, repoRoot } = parseArgs(
    process.argv.slice(2),
  );

  try {
    const result = await validateGitBookDocsFile({
      configPath,
      repoRoot,
      schemaSource,
    });

    if (result.valid) {
      const {
        sections,
        sectionGroups,
        spaces,
        externalLinks,
        openapiSpecs,
        summaryFiles,
        markdownPages,
        relativeLinks,
      } = result.summary;
      console.log(
        `GitBook config valid: ${path.relative(repoRoot, result.configPath) || result.configPath}`,
      );
      console.log(`  Schema: ${result.schemaSource}`);
      console.log(
        `  Verified: ${sections} section(s), ${sectionGroups} section group(s), ${spaces} space(s), ${externalLinks} external link(s), ${openapiSpecs} OpenAPI spec(s), ${summaryFiles} SUMMARY.md file(s), ${markdownPages} Markdown page(s), ${relativeLinks} relative link(s)`,
      );
      process.exit(0);
    }

    console.error(
      `GitBook config validation failed (${result.issues.length} issue${result.issues.length === 1 ? "" : "s"}):`,
    );
    for (const issue of result.issues) {
      console.error(`  [${issue.category}] ${issue.path}: ${issue.message}`);
    }
    process.exit(1);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`GitBook config validation error: ${message}`);
    process.exit(1);
  }
}

void main();
