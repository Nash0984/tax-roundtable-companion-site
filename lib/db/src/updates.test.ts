import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout } from "node:timers/promises";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import pg from "pg";
import {
  DB_UPDATES,
  applyDbUpdates,
  stripTransactionControl,
  type DbUpdate,
} from "./updates";

const dbDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nameOf = (update: DbUpdate) => path.basename(update.file);
const older = DB_UPDATES.filter((update) => update.alreadyApplied && !update.runIfAbsent);
const HANDOUTS = ["0013-handouts.sql", "0017-seed-handouts.sql"];
const TRIM = "0016-trim-home-tasks-and-community-link.sql";
// The list as it stood when it was introduced. Later files change content on purpose.
const FIRST_LIST = DB_UPDATES.slice(0, DB_UPDATES.findIndex((u) => nameOf(u) === HANDOUTS[1]) + 1);
const LATER = DB_UPDATES.slice(FIRST_LIST.length).map(nameOf);
const POOL_SIZE = 4;
// Up to ten seconds for the server to close the connections of one database.
const CLOSE_WAIT_MS = 50;
const CLOSE_TRIES = 200;
// Error text naming the failed file and cause: matches "seeds/9002-bad.sql: division by zero", rejects "9002-bad.sql".
const FAILED_SEED = /9002-bad\.sql.*division by zero/;
// File name in an error: matches "9001-bad.sql failed", rejects "9001-bad-sql".
const BAD_FILE = /9001-bad\.sql/;
// File name in an error: matches "not listed: seeds/9001-unlisted.sql", rejects "unlisted".
const UNLISTED_FILE = /9001-unlisted\.sql/;

/** Runs async work one item at a time, in list order. */
const inOrder = <T>(items: readonly T[], work: (item: T) => Promise<unknown>) =>
  items.reduce<Promise<unknown>>((done, item) => done.then(() => work(item)), Promise.resolve());

describe("database update list", () => {
  it("lists every SQL file in migrations and seeds exactly once", async () => {
    const listed = await Promise.all(
      ["migrations", "seeds"].map(async (folder) =>
        (await readdir(path.join(dbDir, folder)))
          .filter((file) => file.endsWith(".sql"))
          .map((file) => `${folder}/${file}`),
      ),
    );
    const onDisk = listed.flat();
    assert.deepEqual(DB_UPDATES.map((u) => u.file).sort(), onDisk.sort());
    assert.equal(new Set(DB_UPDATES.map(nameOf)).size, DB_UPDATES.length);
  });

  it("marks every file before 0016 as older, and never requires a later one", () => {
    const trim = DB_UPDATES.findIndex((u) => nameOf(u) === TRIM);
    assert.ok(trim >= 0);
    DB_UPDATES.forEach((u, i) =>
      assert.equal(Boolean(u.alreadyApplied && !u.runIfAbsent), i < trim, u.file),
    );
  });

  it("leaves no file able to commit or roll back the shared transaction", async () => {
    // Accepts a line that is only a transaction command: matches "COMMIT;", rejects "END" (no semicolon, as in a DO block).
    const command = /^\s*(BEGIN|COMMIT|ROLLBACK|END|START\s+TRANSACTION)(\s+(TRANSACTION|WORK))?\s*;/im;
    await inOrder(DB_UPDATES, async (update) => {
      const sql = await readFile(path.join(dbDir, update.file), "utf8");
      assert.doesNotMatch(stripTransactionControl(sql), command, update.file);
    });
  });

  it("removes BEGIN and COMMIT lines but keeps a DO block", () => {
    const sql = "BEGIN;\nDO $$\nBEGIN\n  NULL;\nEND\n$$;\nCOMMIT;\n";
    assert.equal(stripTransactionControl(sql).trim(), "DO $$\nBEGIN\n  NULL;\nEND\n$$;");
  });
});

// Needs a throwaway PostgreSQL 16 with pgvector. The URL must be a superuser
// on a disposable server: each test creates and drops its own database.
const adminUrl = process.env.DB_UPDATES_TEST_URL;
if (process.env.CI && !adminUrl) {
  throw new Error("DB_UPDATES_TEST_URL must be set in CI, or these tests would be skipped unseen.");
}

describe("applying database updates", { skip: !adminUrl && "DB_UPDATES_TEST_URL not set" }, () => {
  let admin: pg.Client;
  const pools: pg.Pool[] = [];
  const databases: string[] = [];
  const folders: string[] = [];

  before(async () => {
    admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
  });

  after(async () => {
    await Promise.all(pools.map((pool) => pool.end()));
    // end() resolves before the server has closed each connection. Forcing the drop at that
    // moment made this file fail by chance, so wait for the connections to go first.
    await inOrder(databases, async (name) => {
      await allConnectionsClosed(name);
      await admin.query(`DROP DATABASE ${name}`);
    });
    await Promise.all(folders.map((folder) => rm(folder, { recursive: true, force: true })));
    await admin.end();
  });

  async function allConnectionsClosed(name: string, triesLeft = CLOSE_TRIES): Promise<void> {
    const { rows } = await admin.query("SELECT count(*)::int AS open FROM pg_stat_activity WHERE datname = $1", [name]);
    if (rows[0].open === 0) return;
    assert.ok(triesLeft > 0, `${name} still has ${rows[0].open} open connections`);
    await setTimeout(CLOSE_WAIT_MS);
    await allConnectionsClosed(name, triesLeft - 1);
  }

  async function freshDatabase(): Promise<pg.Pool> {
    const name = `updates_test_${process.pid}_${databases.length}`;
    await admin.query(`CREATE DATABASE ${name}`);
    databases.push(name);
    const url = new URL(adminUrl!);
    url.pathname = `/${name}`;
    const pool = new pg.Pool({ connectionString: url.toString(), max: POOL_SIZE });
    pools.push(pool);
    return pool;
  }

  /** The live shape: older files run by hand, so only some recorded themselves. */
  async function liveLikeDatabase(files: DbUpdate[] = older): Promise<pg.Pool> {
    const pool = await freshDatabase();
    await inOrder(files, async (update) =>
      pool.query(await readFile(path.join(dbDir, update.file), "utf8")),
    );
    return pool;
  }

  async function run(pool: pg.Pool, options: { dir?: string; updates?: DbUpdate[] } = {}) {
    const client = await pool.connect();
    try {
      return await applyDbUpdates(client, { dir: options.dir ?? dbDir, updates: options.updates });
    } finally {
      client.release();
    }
  }

  async function ledger(pool: pg.Pool): Promise<string[]> {
    const { rows } = await pool.query("SELECT name FROM schema_migrations ORDER BY name");
    return rows.map((row) => row.name);
  }

  /** Every row of every public table, including updated_at. */
  async function snapshot(pool: pg.Pool): Promise<Record<string, unknown>> {
    const tables = await pool.query(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename",
    );
    const result: Record<string, unknown> = {};
    await inOrder(tables.rows, async ({ tablename }) => {
      const { rows } = await pool.query(`SELECT t::text AS row FROM ${tablename} AS t ORDER BY 1`);
      result[tablename] = rows.map((r) => r.row);
    });
    return result;
  }

  /** A copy of the SQL folder with extra files appended to the list. */
  async function withExtraFiles(files: Record<string, string>) {
    const dir = await mkdtemp(path.join(tmpdir(), "db-updates-"));
    folders.push(dir);
    await cp(path.join(dbDir, "migrations"), path.join(dir, "migrations"), { recursive: true });
    await cp(path.join(dbDir, "seeds"), path.join(dir, "seeds"), { recursive: true });
    await Promise.all(
      Object.entries(files).map(([file, sql]) => writeFile(path.join(dir, file), sql)),
    );
    const updates = [...DB_UPDATES, ...Object.keys(files).map((file) => ({ file }))];
    return { dir, updates };
  }

  /** A copy of the SQL folder holding only the files of FIRST_LIST. */
  async function firstListFolder() {
    const dir = await mkdtemp(path.join(tmpdir(), "db-updates-"));
    folders.push(dir);
    await Promise.all(["migrations", "seeds"].map((folder) => mkdir(path.join(dir, folder))));
    await Promise.all(FIRST_LIST.map((u) => cp(path.join(dbDir, u.file), path.join(dir, u.file))));
    return { dir };
  }

  it("builds an empty database from nothing and records every file", async () => {
    const pool = await freshDatabase();
    const result = await run(pool);
    assert.deepEqual(result.applied, DB_UPDATES.map(nameOf));
    assert.deepEqual(result.markedApplied, []);
    assert.deepEqual(await ledger(pool), DB_UPDATES.map(nameOf).sort());
    const { rows } = await pool.query("SELECT href FROM site_prompts WHERE id = 'task-scope'");
    assert.equal(rows[0].href, "/tools/?tab=triage");
  });

  it("changes nothing on a second run", async () => {
    const pool = await freshDatabase();
    await run(pool);
    const beforeSecondRun = await snapshot(pool);
    const result = await run(pool);
    assert.deepEqual(result, { applied: [], markedApplied: [] });
    assert.deepEqual(await snapshot(pool), beforeSecondRun);
  });

  it("marks older files on a live-like database, keeps moderator edits and runs the rest", async () => {
    const pool = await liveLikeDatabase();
    await pool.query("UPDATE guides SET title = 'Moderator title'");
    await pool.query("UPDATE efile_reject_codes SET is_active = false, summary = 'Moderator summary'");
    await pool.query("UPDATE tax_parameters SET value_text = 'Moderator value'");
    const edited = async () => {
      const all = await snapshot(pool);
      return [all.guides, all.efile_reject_codes, all.tax_parameters];
    };
    const editsBefore = await edited();
    const recordedByHand = await ledger(pool);

    const { dir } = await firstListFolder();
    const result = await run(pool, { dir, updates: FIRST_LIST });

    assert.deepEqual(result.applied, [TRIM, ...HANDOUTS]);
    assert.deepEqual(
      result.markedApplied,
      older.map(nameOf).filter((name) => !recordedByHand.includes(name)),
    );
    assert.deepEqual(await ledger(pool), FIRST_LIST.map(nameOf).sort());
    assert.deepEqual(await edited(), editsBefore);
    const link = await pool.query("SELECT is_active FROM site_links WHERE id = 'vitaresources-community'");
    assert.equal(link.rows[0].is_active, false);
    const task = await pool.query("SELECT href FROM site_prompts WHERE id = 'task-current-numbers'");
    assert.equal(task.rows[0].href, "/figures/");
  });

  it("records handout files already run by hand, without overwriting edits", async () => {
    const handouts = DB_UPDATES.filter((u) => HANDOUTS.includes(nameOf(u)));
    const pool = await liveLikeDatabase([...older, ...handouts]);
    await pool.query("UPDATE handouts SET title = 'Edited by hand'");
    await pool.query("DELETE FROM handouts WHERE id = 'check-your-w-2'");
    const { rows: before } = await pool.query("SELECT id, title FROM handouts ORDER BY id");

    const result = await run(pool);

    assert.deepEqual(result.applied, [TRIM, ...LATER]);
    assert.ok(result.markedApplied.includes("0017-seed-handouts.sql"));
    const { rows: kept } = await pool.query(
      "SELECT id, title FROM handouts WHERE title = 'Edited by hand' ORDER BY id",
    );
    assert.ok(before.length > 0);
    assert.deepEqual(kept, before);
    const { rows: deleted } = await pool.query("SELECT id FROM handouts WHERE id = 'check-your-w-2'");
    assert.deepEqual(deleted, []);
  });

  it("corrects the two reject codes that carried another code's meaning, unless a moderator changed them", async () => {
    const meaning = async (pool: pg.Pool) => {
      const { rows } = await pool.query(
        "SELECT code, title FROM efile_reject_codes WHERE code IN ('IND-516-01', 'SH-F1040-520-01') ORDER BY code",
      );
      return rows.map((row) => row.title);
    };
    const untouched = await liveLikeDatabase();
    await run(untouched);
    assert.deepEqual(await meaning(untouched), [
      "Filer is claimed as a dependent on another return",
      "Schedule H employer number does not match",
    ]);

    const changed = await liveLikeDatabase();
    await changed.query("UPDATE efile_reject_codes SET title = 'Moderator title', summary = 'Moderator summary'");
    await run(changed);
    assert.deepEqual(await meaning(changed), ["Moderator title", "Moderator title"]);
    const { rows } = await changed.query("SELECT title FROM efile_reject_codes WHERE code = 'IND-507-01'");
    assert.equal(rows[0].title, "Dependent already claimed on another accepted return");
  });

  it("stops without changing anything when an existing database lacks an older file", async () => {
    const pool = await liveLikeDatabase(
      // Drops three files by prefix: matches "seeds/0010-seed-x.sql", rejects "migrations/0010-remove-x.sql".
      older.filter((u) => !/0011-seed|0012-reject|0010-seed/.test(u.file)),
    );
    const stateBefore = await snapshot(pool);
    await assert.rejects(run(pool), (error: Error) =>
      [
        "0012-reject-codes.sql",
        "0010-seed-common-reject-codes.sql",
        "0011-seed-official-irs-site-coordinator-links.sql",
      ].every((name) => error.message.includes(name)),
    );
    assert.deepEqual(await snapshot(pool), stateBefore);
  });

  it("applies each file once when two copies start together", async () => {
    const pool = await liveLikeDatabase();
    const { dir, updates } = await withExtraFiles({
      "seeds/9001-once.sql":
        "CREATE TABLE IF NOT EXISTS once_log (n serial);\nSELECT pg_sleep(1);\nINSERT INTO once_log DEFAULT VALUES;",
    });
    const results = await Promise.all([run(pool, { dir, updates }), run(pool, { dir, updates })]);
    const [idle, worked] = results.map((r) => r.applied).sort((a, b) => a.length - b.length);
    assert.deepEqual(idle, []);
    assert.deepEqual(worked, [TRIM, ...HANDOUTS, ...LATER, "9001-once.sql"]);
    const { rows } = await pool.query("SELECT count(*)::int AS n FROM once_log");
    assert.equal(rows[0].n, 1);
  });

  it("rolls back every pending file when one fails, and names it", async () => {
    const pool = await liveLikeDatabase();
    const { dir, updates } = await withExtraFiles({
      "migrations/9001-good.sql": "BEGIN;\nCREATE TABLE good_table (n int);\nCOMMIT;\n",
      "seeds/9002-bad.sql": "BEGIN;\nUPDATE guides SET title = 'x';\nSELECT 1/0;\nCOMMIT;\n",
    });
    const stateBefore = await snapshot(pool);
    await assert.rejects(run(pool, { dir, updates }), FAILED_SEED);
    assert.deepEqual(await snapshot(pool), stateBefore);
  });

  it("leaves an empty database empty when a file fails", async () => {
    const pool = await freshDatabase();
    const { dir, updates } = await withExtraFiles({ "seeds/9001-bad.sql": "SELECT 1/0;" });
    await assert.rejects(run(pool, { dir, updates }), BAD_FILE);
    assert.deepEqual(await snapshot(pool), {});
  });

  it("refuses to start when a SQL file is not on the list", async () => {
    const pool = await freshDatabase();
    const { dir } = await withExtraFiles({ "seeds/9001-unlisted.sql": "SELECT 1;" });
    await assert.rejects(run(pool, { dir }), UNLISTED_FILE);
    assert.deepEqual(await snapshot(pool), {});
  });

  // On the live database an administrator made the older tables. The site's own account can
  // read and write their rows but cannot alter them, so a later file must not try to.
  it("runs every later file as an account that does not own the older tables", async () => {
    const pool = await liveLikeDatabase();
    const role = `updates_site_account_${process.pid}`;
    await admin.query(`CREATE ROLE ${role}`);
    await pool.query(`GRANT USAGE, CREATE ON SCHEMA public TO ${role}`);
    await pool.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${role}`);
    const client = await pool.connect();
    try {
      await client.query(`SET ROLE ${role}`);
      const { applied } = await applyDbUpdates(client, { dir: dbDir });
      assert.deepEqual(applied, [TRIM, ...HANDOUTS, ...LATER]);
    } finally {
      await client.query("RESET ROLE");
      client.release();
      await pool.query(`DROP OWNED BY ${role} CASCADE`);
      await admin.query(`DROP ROLE ${role}`);
    }
  });

  it("needs no CREATE right on the schema once the ledger exists", async () => {
    const pool = await freshDatabase();
    await run(pool);
    const role = `updates_reader_${process.pid}`;
    await admin.query(`CREATE ROLE ${role}`);
    await pool.query(`GRANT SELECT ON schema_migrations TO ${role}`);
    const client = await pool.connect();
    try {
      await client.query(`SET ROLE ${role}`);
      assert.deepEqual(await applyDbUpdates(client, { dir: dbDir }), {
        applied: [],
        markedApplied: [],
      });
    } finally {
      await client.query("RESET ROLE");
      client.release();
      await pool.query(`REVOKE ALL ON schema_migrations FROM ${role}`);
      await admin.query(`DROP ROLE ${role}`);
    }
  });
});
