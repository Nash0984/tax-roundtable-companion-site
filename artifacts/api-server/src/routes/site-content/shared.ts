import type { Request, Response } from "express";
import { getNeonPool, NeonNotConfiguredError } from "@workspace/db/neon";
import { logger } from "../../lib/logger";
import {
  isModeratorRole,
  resolvePartnerAccess,
  type PartnerAuthDeps,
} from "../../lib/partner-auth";

export const BOOTSTRAP_CACHE_TTL_MS = 30_000;

export type SitePayloadKey = "bootstrap" | "training" | "shell" | "figures" | "lettersAndRejects";

export interface SitePayloads {
  bootstrap: Record<string, unknown>;
  training: Record<string, unknown>;
  shell: Record<string, unknown>;
  figures: Record<string, unknown>;
  lettersAndRejects: Record<string, unknown>;
  guidesBySlug: Map<string, Record<string, unknown>>;
}

export interface BootstrapCacheEntry {
  expiresAt: number;
  payload?: SitePayloads;
  inflight?: Promise<SitePayloads>;
}

export const bootstrapCacheByPool = new WeakMap<object, BootstrapCacheEntry>();

export function invalidateBootstrapCache(pool?: object): void {
  if (pool) {
    bootstrapCacheByPool.delete(pool);
  }
}

export function isUndefinedTableError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    String((err as { code?: unknown }).code) === "42P01"
  );
}

export async function requireSiteModerator(
  req: Request,
  res: Response,
  pool: ReturnType<typeof getNeonPool>,
  authDeps?: PartnerAuthDeps,
): Promise<boolean> {
  const access = await resolvePartnerAccess(req, pool, authDeps);
  if (!access.authenticated || !access.userId) {
    res.status(401).json({
      error: "Sign in with a verified moderator account to manage volunteer reference content.",
      code: "UNAUTHORIZED",
    });
    return false;
  }
  if (!access.verifiedMember || !isModeratorRole(access.role)) {
    res.status(403).json({
      error: "Verified moderator access is required to manage volunteer reference content.",
      code: "MODERATOR_REQUIRED",
    });
    return false;
  }
  return true;
}

export function toIsoDate(value: unknown): string {
  if (!value) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const str = String(value);
  return str.length >= 10 ? str.slice(0, 10) : str;
}

export function toIsoTimestamp(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

export function handleDbError(res: Response, err: unknown, context: string) {
  if (err instanceof NeonNotConfiguredError) {
    res.status(503).json({
      error: err.message,
      code: err.code,
    });
    return;
  }
  logger.error({ err, context }, "Database request failed");
  res.status(500).json({
    error: "The live reference service could not complete this request. Try again shortly.",
    code: "DB_ERROR",
  });
}

export interface SiteContentRouterDeps {
  getPool?: () => ReturnType<typeof getNeonPool>;
  authDeps?: PartnerAuthDeps;
}
