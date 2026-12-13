import { getFirestoreDatabase } from "@/google-cloud/firestore-database";
import { PostgresDatabase, type Database } from "./document-database";
import { usesPostgres } from "./field-values";
import { getPostgresPool } from "./postgres-connection";

export { FieldValue } from "./field-values";
export { ALREADY_EXISTS } from "./document-database";

// Where the site keeps its data:
// - DATABASE_URL set: Postgres on Neon (the "documents" table in db/migrations).
// - Otherwise: Cloud Firestore.

/** Firestore collection names, now also the collection column in the Postgres table. */
export const COLLECTIONS = {
  guides: "guides",
  topicSignals: "topicSignals",
  guideSuggestions: "guideSuggestions",
  sourceChecks: "sourceChecks",
  errata: "errata",
  files: "files",
  members: "members",
  siteStatus: "siteStatus",
  automationState: "automationState",
} as const;

let database: Database | undefined;

export function getDatabase(): Database {
  if (!database) database = usesPostgres() ? new PostgresDatabase(getPostgresPool()) : getFirestoreDatabase();
  return database;
}
