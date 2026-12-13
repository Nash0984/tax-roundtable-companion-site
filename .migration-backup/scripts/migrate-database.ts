import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

// Applies the files in db/migrations that have not run yet, in name order, and records each one
// in schema_migrations. Use Neon's direct address (no "-pooler" in the host name):
//   DATABASE_URL_UNPOOLED=postgres://... npm run db:migrate
// Safe to run again: it skips files already recorded.

const MIGRATIONS_FOLDER = path.join(process.cwd(), "db/migrations");

async function main() {
  const address = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!address) throw new Error("Set DATABASE_URL_UNPOOLED (Neon's direct address) before running db:migrate.");
  const client = new Client({ connectionString: address });
  await client.connect();
  try {
    await client.query("create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())");
    const applied = new Set((await client.query("select name from schema_migrations")).rows.map((row) => String(row.name)));
    const pending = readdirSync(MIGRATIONS_FOLDER)
      .filter((name) => name.endsWith(".sql") && !applied.has(name))
      .sort();
    await pending.reduce(async (previous, name) => {
      await previous;
      await client.query("begin");
      try {
        await client.query(readFileSync(path.join(MIGRATIONS_FOLDER, name), "utf8"));
        await client.query("insert into schema_migrations (name) values ($1)", [name]);
        await client.query("commit");
        console.log(`Applied ${name}`);
      } catch (error) {
        await client.query("rollback");
        throw error;
      }
    }, Promise.resolve());
    console.log(pending.length === 0 ? "Database is up to date." : `Applied ${pending.length} migration(s).`);
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "The migration failed.");
  process.exitCode = 1;
});
