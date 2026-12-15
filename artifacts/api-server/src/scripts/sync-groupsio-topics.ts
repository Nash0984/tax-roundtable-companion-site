/**
 * Read-only Groups.io Owner Topic Miner CLI
 *
 * Uses the owner's Groups.io API key (GROUPS_IO_API_KEY) read-only to discover the main group
 * and subgroups (`getgroup`, `getsubgroups`), paginate topics (`gettopics`), scrub personal
 * details from `subject` + `summary` in memory, classify into the 8 fixed topic areas, and
 * upsert monthly aggregate counts into Neon (`topic_signals`, `guide_suggestions`, `sync_state`).
 *
 * Never stores member names, email addresses, or raw post text, and never modifies Groups.io.
 *
 * Usage:
 *   pnpm --filter @workspace/api-server run sync:groupsio-topics
 *   pnpm --filter @workspace/api-server run sync:groupsio-topics -- --dry-run
 *   pnpm --filter @workspace/api-server run sync:groupsio-topics -- --max-pages=20
 */

import { getNeonPool } from "@workspace/db/neon";
import { syncGroupsIoTopicSignals } from "../lib/groupsio-topic-miner";

function parseArg(args: string[], prefix: string): string | undefined {
  return args.find((a) => a.startsWith(prefix))?.slice(prefix.length);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const groupName = parseArg(args, "--group-name=") ?? process.env.GROUPS_IO_GROUP_NAME;
  const maxPagesRaw = parseArg(args, "--max-pages=");
  const thresholdRaw = parseArg(args, "--threshold=") ?? process.env.GUIDE_SUGGESTION_THRESHOLD;
  const apiKey = process.env.GROUPS_IO_API_KEY ?? "";

  const pool = getNeonPool();
  try {
    const summary = await syncGroupsIoTopicSignals(pool, {
      apiKey,
      groupName,
      maxPages: maxPagesRaw ? Number(maxPagesRaw) : undefined,
      suggestionThreshold: thresholdRaw ? Number(thresholdRaw) : 10,
      dryRun,
    });
    // Log counts only; never log message text, subjects, or credentials.
    console.log(JSON.stringify({ job: "groupsio-topic-miner", ...summary }));
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(
    "Groups.io topic miner failed:",
    err instanceof Error ? err.message : String(err),
  );
  process.exit(1);
});
