import pg from "pg";

const { Pool } = pg;

export class NeonNotConfiguredError extends Error {
  readonly code = "DB_NOT_CONFIGURED" as const;

  constructor() {
    super(
      "NEON_DATABASE_URL is not configured. Add your Neon connection string as a secret named NEON_DATABASE_URL.",
    );
    this.name = "NeonNotConfiguredError";
  }
}

let cachedPool: pg.Pool | null = null;
let cachedConnectionString: string | null = null;

export function isNeonConfigured(): boolean {
  return Boolean(process.env.NEON_DATABASE_URL?.trim());
}

export function getNeonPool(): pg.Pool {
  const connectionString = process.env.NEON_DATABASE_URL?.trim();
  if (!connectionString) {
    throw new NeonNotConfiguredError();
  }

  if (!cachedPool || cachedConnectionString !== connectionString) {
    if (cachedPool) {
      void cachedPool.end().catch(() => undefined);
    }
    cachedPool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
    cachedConnectionString = connectionString;
  }

  return cachedPool;
}

export async function closeNeonPool(): Promise<void> {
  if (cachedPool) {
    const poolToClose = cachedPool;
    cachedPool = null;
    cachedConnectionString = null;
    await poolToClose.end();
  }
}
