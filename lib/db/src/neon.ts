import { neonConfig, Pool } from "@neondatabase/serverless";
import ws from "ws";

// Neon's serverless driver speaks to Neon over HTTPS and WebSocket, so it works
// in hosts that only allow outbound HTTPS. Node needs a WebSocket constructor.
neonConfig.webSocketConstructor = ws;
// Single queries go over fetch (HTTP). Transactions and pool.connect() use WebSocket.
neonConfig.poolQueryViaFetch = true;

export class NeonNotConfiguredError extends Error {
  readonly code = "DB_NOT_CONFIGURED" as const;

  constructor() {
    super(
      "NEON_DATABASE_URL is not configured. Add your Neon connection string as a secret named NEON_DATABASE_URL.",
    );
    this.name = "NeonNotConfiguredError";
  }
}

let cachedPool: Pool | null = null;
let cachedConnectionString: string | null = null;
const LEGACY_SSL_MODES = new Set(["prefer", "require", "verify-ca"]);

export function normalizeNeonConnectionString(connectionString: string): string {
  const url = new URL(connectionString);
  const sslMode = url.searchParams.get("sslmode")?.toLowerCase();

  if (sslMode && LEGACY_SSL_MODES.has(sslMode)) {
    url.searchParams.set("sslmode", "verify-full");
  }

  return url.toString();
}

export function isNeonConfigured(): boolean {
  return Boolean(process.env.NEON_DATABASE_URL?.trim());
}

export function getNeonPool(): Pool {
  const connectionString = process.env.NEON_DATABASE_URL?.trim();
  if (!connectionString) {
    throw new NeonNotConfiguredError();
  }

  if (!cachedPool || cachedConnectionString !== connectionString) {
    if (cachedPool) {
      void cachedPool.end().catch(() => undefined);
    }
    cachedPool = new Pool({
      connectionString: normalizeNeonConnectionString(connectionString),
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
