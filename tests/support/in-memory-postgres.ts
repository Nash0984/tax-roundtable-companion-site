import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import type { SqlPool } from "@/storage/document-database";

// A real Postgres (PGlite, in this process) with the site's schema, for tests.

export async function createInMemoryPostgres(): Promise<SqlPool> {
  const database = new PGlite();
  await database.exec(readFileSync(path.join(process.cwd(), "db/migrations/0001-documents.sql"), "utf8"));
  return {
    query: (text, values) => database.query(text, values as unknown[]),
    transaction: (work) => database.transaction((transaction) => work({ query: (text, values) => transaction.query(text, values as unknown[]) })),
  };
}
