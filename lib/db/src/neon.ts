import { Pool } from "pg";

export class NeonNotConfiguredError extends Error {
  readonly code = "DB_NOT_CONFIGURED" as const;

  constructor() {
    super(
      "DATABASE_URL is not configured. Mount DATABASE_URL (Cloud SQL) or NEON_DATABASE_URL via Secret Manager.",
    );
    this.name = "NeonNotConfiguredError";
  }
}

export { NeonNotConfiguredError as DbNotConfiguredError };

let cachedPool: Pool | null = null;
let cachedConnectionString: string | null = null;
const LEGACY_SSL_MODES = new Set(["prefer", "require", "verify-ca"]);

export function normalizeNeonConnectionString(connectionString: string): string {
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    // Cloud SQL Unix socket URLs (e.g. postgresql://user:pass@/db?host=/cloudsql/...)
    // omit the TCP host, which causes WHATWG new URL() to throw ERR_INVALID_URL.
    return connectionString;
  }
  const sslMode = url.searchParams.get("sslmode")?.toLowerCase();

  if (sslMode && LEGACY_SSL_MODES.has(sslMode)) {
    url.searchParams.set("sslmode", "verify-full");
  }

  return url.toString();
}

function readConfiguredConnectionString(): string | undefined {
  return process.env.DATABASE_URL?.trim() || process.env.NEON_DATABASE_URL?.trim() || undefined;
}

export function isNeonConfigured(): boolean {
  return Boolean(readConfiguredConnectionString());
}

const DEFAULT_POOL_MAX = 5;
const MIN_POOL_MAX = 1;
const MAX_POOL_MAX = 50;

export function resolvePoolMax(raw = process.env.DB_POOL_MAX): number {
  const trimmed = raw?.trim();
  if (!trimmed || !/^\d+$/.test(trimmed)) {
    return DEFAULT_POOL_MAX;
  }
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed < MIN_POOL_MAX) {
    return DEFAULT_POOL_MAX;
  }
  return Math.min(parsed, MAX_POOL_MAX);
}

export function getNeonPool(): Pool {
  const connectionString = readConfiguredConnectionString();
  if (!connectionString) {
    throw new NeonNotConfiguredError();
  }

  if (!cachedPool || cachedConnectionString !== connectionString) {
    if (cachedPool) {
      void cachedPool.end().catch(() => undefined);
    }
    const pool = new Pool({
      connectionString: normalizeNeonConnectionString(connectionString),
      max: resolvePoolMax(),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
    pool.on("error", () => {
      // Prevent unhandled idle-client error events from crashing the server process.
    });
    cachedPool = pool;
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

export {
  getNeonPool as getDbPool,
  isNeonConfigured as isDbConfigured,
  closeNeonPool as closeDbPool,
};
