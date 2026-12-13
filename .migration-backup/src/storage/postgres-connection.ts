import { Pool } from "pg";
import type { SqlConnection, SqlPool } from "./document-database";

// One connection pool per process, to the Neon database named by DATABASE_URL.
// Use Neon's pooled address (the host name with "-pooler") so many short-lived servers share
// a few real connections.

const MOST_CONNECTIONS = 5;
const WAIT_FOR_CONNECTION_MS = 15_000;
const CLOSE_IDLE_CONNECTION_MS = 30_000;

export function wrapPgPool(pool: Pool): SqlPool {
  return {
    query: (text, values) => pool.query(text, values as unknown[]),
    async transaction<T>(work: (connection: SqlConnection) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const result = await work({ query: (text, values) => client.query(text, values as unknown[]) });
        await client.query("commit");
        return result;
      } catch (error) {
        await client.query("rollback").catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
    },
  };
}

let sharedPool: SqlPool | undefined;

export function getPostgresPool(): SqlPool {
  if (!sharedPool) {
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: MOST_CONNECTIONS,
      connectionTimeoutMillis: WAIT_FOR_CONNECTION_MS,
      idleTimeoutMillis: CLOSE_IDLE_CONNECTION_MS,
    });
    // Neon closes idle connections when its compute sleeps. Without this listener, that
    // would crash the process instead of opening a new connection on the next query.
    pool.on("error", (error) => console.error("An idle database connection closed.", error.message));
    sharedPool = wrapPgPool(pool);
  }
  return sharedPool;
}
