import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import type { PoolClient } from "pg";
import { DB_UPDATES, type DbUpdate } from "./update-list";

export { DB_UPDATES, type DbUpdate };

export interface DbUpdateResult {
  /** Files that ran. */
  applied: string[];
  /** Older files recorded without running. */
  markedApplied: string[];
}

export interface DbUpdateOptions {
  /** The folder holding `migrations/` and `seeds/`. */
  dir: string;
  updates?: DbUpdate[];
}

// Any fixed number works; every copy of the server must use the same one.
const LOCK_KEY = 7_246_001;
// How long one statement waits for a table that live traffic is using.
const TABLE_LOCK_TIMEOUT = "60s";

// Accepts a line holding only "BEGIN;" or "COMMIT;". Rejects the bare "BEGIN" that opens a DO block.
const TRANSACTION_LINE = /^[ \t]*(BEGIN|COMMIT)[ \t]*;[ \t]*\r?$/gim;

/** The runner owns the transaction, so a file's own BEGIN and COMMIT are removed. */
export function stripTransactionControl(sql: string): string {
  return sql.replace(TRANSACTION_LINE, "");
}

/** Runs async work one item at a time, in order. */
function inOrder<T>(items: readonly T[], work: (item: T) => Promise<unknown>) {
  return items.reduce<Promise<unknown>>(
    (done, item) => done.then(() => work(item)),
    Promise.resolve(),
  );
}

async function scalar(client: PoolClient, sql: string): Promise<unknown> {
  const { rows } = await client.query({ text: sql, rowMode: "array" });
  return rows[0]?.[0];
}

async function assertEveryFileListed(dir: string, updates: DbUpdate[]) {
  const listed = new Set(updates.map((update) => update.file));
  const folders = await Promise.all(
    ["migrations", "seeds"].map(async (folder) =>
      (await readdir(path.join(dir, folder)))
        .filter((file) => file.endsWith(".sql"))
        .map((file) => `${folder}/${file}`),
    ),
  );
  const unlisted = folders.flat().filter((file) => !listed.has(file));
  if (unlisted.length > 0) {
    throw new Error(`SQL files missing from update-list.ts: ${unlisted.join(", ")}`);
  }
}

/** Returns the files whose effect the database does not show. */
async function findAbsent(client: PoolClient, updates: DbUpdate[]): Promise<DbUpdate[]> {
  const absent: DbUpdate[] = [];
  await inOrder(updates, async (update) => {
    await client.query("SAVEPOINT presence");
    try {
      if ((await scalar(client, update.alreadyApplied!)) !== true) absent.push(update);
      await client.query("RELEASE SAVEPOINT presence");
    } catch {
      // The query names a table or column that is not there.
      await client.query("ROLLBACK TO SAVEPOINT presence");
      absent.push(update);
    }
  });
  return absent;
}

async function record(client: PoolClient, name: string) {
  await client.query(
    "INSERT INTO schema_migrations (name) VALUES ($1) ON CONFLICT (name) DO NOTHING",
    [name],
  );
}

async function runFile(client: PoolClient, dir: string, file: string) {
  try {
    const resolved = path.resolve(dir, file); if (!resolved.startsWith(path.resolve(dir) + path.sep)) { throw new Error(`Path outside updates directory: ${file}`); } const sql = await readFile(resolved, "utf8");
    await client.query(stripTransactionControl(sql));
    await record(client, path.basename(file));
  } catch (error) {
    throw new Error(`Database update ${file}: ${(error as Error).message}`, { cause: error });
  }
}

async function applyPending(
  client: PoolClient,
  dir: string,
  updates: DbUpdate[],
): Promise<DbUpdateResult> {
  // Held until the transaction ends. A second copy waits here, then finds nothing to do.
  await client.query("SELECT pg_advisory_xact_lock($1)", [LOCK_KEY]);
  await client.query(`SET LOCAL lock_timeout = '${TABLE_LOCK_TIMEOUT}'`);

  // Checked first because CREATE TABLE IF NOT EXISTS needs CREATE on the schema even when it exists.
  if ((await scalar(client, "SELECT to_regclass('public.schema_migrations') IS NULL")) === true) {
    await client.query(
      "CREATE TABLE schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
    );
  }
  const { rows } = await client.query("SELECT name FROM schema_migrations");
  const recorded = new Set<string>(rows.map((row) => row.name));
  const pending = updates.filter((update) => !recorded.has(path.basename(update.file)));

  // All updates share one transaction, so a database is never left half built.
  const isNewDatabase =
    (await scalar(client, "SELECT to_regclass('public.tax_seasons') IS NULL")) === true;
  const checked = isNewDatabase ? [] : pending.filter((update) => update.alreadyApplied);
  const absent = await findAbsent(client, checked);
  const adopted = checked.filter((update) => !absent.includes(update));
  const missing = absent.filter((update) => !update.runIfAbsent).map((update) => update.file);
  if (missing.length > 0) {
    throw new Error(
      `The database does not show these older files as applied: ${missing.join(", ")}. ` +
        "They are not run automatically because that could overwrite edits. " +
        "See the deployment runbook.",
    );
  }

  const toRun = pending.filter((update) => !adopted.includes(update));
  await inOrder(adopted, (update) => record(client, path.basename(update.file)));
  await inOrder(toRun, (update) => runFile(client, dir, update.file));

  return {
    applied: toRun.map((update) => path.basename(update.file)),
    markedApplied: adopted.map((update) => path.basename(update.file)),
  };
}

/**
 * Applies every update not yet recorded in schema_migrations, once. On any
 * error the whole run is rolled back and the error is thrown.
 */
export async function applyDbUpdates(
  client: PoolClient,
  { dir, updates = DB_UPDATES }: DbUpdateOptions,
): Promise<DbUpdateResult> {
  await assertEveryFileListed(dir, updates);
  await client.query("BEGIN ISOLATION LEVEL READ COMMITTED");
  try {
    const result = await applyPending(client, dir, updates);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}
