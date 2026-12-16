import type { Request } from "express";
import { clerkClient, getAuth } from "@clerk/express";
import type { getNeonPool } from "@workspace/db/neon";
import {
  fetchGroupsIoGroupAndSubgroups,
  lookupGroupsIoMemberRole,
  parseGroupNameFromUrl,
  type AppRole,
} from "./groupsio-topic-miner";
import { logger } from "./logger";

type NeonPool = ReturnType<typeof getNeonPool>;

export type PartnerRole = AppRole | null;

export interface PartnerAccessResolution {
  authenticated: boolean;
  userId: string | null;
  verifiedMember: boolean;
  role: PartnerRole;
  organizationDomain: string | null;
  message: string;
  verificationUnavailable?: boolean;
}

export interface PartnerAuthDeps {
  getUserId?: (req: Request) => string | null;
  getVerifiedEmails?: (userId: string) => Promise<string[]>;
  lookupGroupsIoRole?: (email: string) => Promise<AppRole | null>;
  lookupModeratorRole?: (pool: NeonPool, email: string) => Promise<AppRole | null>;
  hasGroupsIoConfig?: () => boolean;
}

const DOMAIN_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

export function extractEmailDomain(email: string): string | null {
  const trimmed = email.trim().toLowerCase();
  const atIndex = trimmed.lastIndexOf("@");
  if (atIndex <= 0 || atIndex === trimmed.length - 1) return null;
  const domain = trimmed.slice(atIndex + 1);
  if (domain.length < 3 || domain.length > 253 || domain.includes("@")) return null;
  if (!DOMAIN_PATTERN.test(domain)) return null;
  return domain;
}

const ROLE_RANK: Record<AppRole, number> = {
  member: 1,
  moderator: 2,
  admin: 3,
};

function higherRole(a: PartnerRole, b: PartnerRole): PartnerRole {
  if (!a) return b;
  if (!b) return a;
  return ROLE_RANK[a] >= ROLE_RANK[b] ? a : b;
}

export function isModeratorRole(role: PartnerRole): boolean {
  return role === "moderator" || role === "admin";
}

function defaultGetUserId(req: Request): string | null {
  try {
    const auth = getAuth(req);
    const claimsUserId =
      auth?.sessionClaims && typeof auth.sessionClaims.userId === "string"
        ? auth.sessionClaims.userId
        : null;
    return claimsUserId || auth?.userId || null;
  } catch {
    return null;
  }
}

async function defaultGetVerifiedEmails(userId: string): Promise<string[]> {
  const user = await clerkClient.users.getUser(userId);
  const verified = (user.emailAddresses ?? [])
    .filter((entry) => entry.verification?.status === "verified" && Boolean(entry.emailAddress))
    .sort((a, b) => {
      if (a.id === user.primaryEmailAddressId) return -1;
      if (b.id === user.primaryEmailAddressId) return 1;
      return 0;
    })
    .map((entry) => entry.emailAddress.trim().toLowerCase());
  return [...new Set(verified)];
}

async function defaultLookupModeratorRole(pool: NeonPool, email: string): Promise<AppRole | null> {
  const res = await pool.query(
    `SELECT role
     FROM moderators
     WHERE lower(email) = $1 AND is_active = true
     LIMIT 1`,
    [email.trim().toLowerCase()],
  );
  const dbRole = res.rows[0]?.role ? String(res.rows[0].role) : "";
  if (dbRole === "owner") return "admin";
  if (dbRole === "moderator" || dbRole === "reviewer") return "moderator";
  return null;
}

let cachedGroupId: { groupId: number; expiresAt: number } | null = null;
const GROUP_CACHE_TTL_MS = 10 * 60 * 1000;

async function resolveGroupsIoGroupId(pool: NeonPool, apiKey: string): Promise<number | null> {
  if (cachedGroupId && cachedGroupId.expiresAt > Date.now()) {
    return cachedGroupId.groupId;
  }

  const syncRes = await pool.query(
    `SELECT target_url
     FROM sync_state
     WHERE source_key = 'groupsio-main'
     LIMIT 1`,
  );
  const targetUrl = String(syncRes.rows[0]?.target_url ?? "").trim();
  const groupName = parseGroupNameFromUrl(targetUrl);
  if (!groupName) {
    logger.warn({ sourceKey: "groupsio-main" }, "Could not parse Groups.io group name from sync_state");
    return null;
  }

  const { mainGroup } = await fetchGroupsIoGroupAndSubgroups({
    apiKey,
    groupName,
  });
  if (!mainGroup?.id) return null;

  cachedGroupId = {
    groupId: mainGroup.id,
    expiresAt: Date.now() + GROUP_CACHE_TTL_MS,
  };
  return mainGroup.id;
}

export async function resolvePartnerAccess(
  req: Request,
  pool: NeonPool,
  deps: PartnerAuthDeps = {},
): Promise<PartnerAccessResolution> {
  const getUserId = deps.getUserId ?? defaultGetUserId;
  const userId = getUserId(req);

  if (!userId) {
    return {
      authenticated: false,
      userId: null,
      verifiedMember: false,
      role: null,
      organizationDomain: null,
      message: "Sign in with your partner account to verify Groups.io membership.",
    };
  }

  const getVerifiedEmails = deps.getVerifiedEmails ?? defaultGetVerifiedEmails;
  let verifiedEmails: string[];
  try {
    verifiedEmails = await getVerifiedEmails(userId);
  } catch (err) {
    logger.error({ err }, "Failed to read verified email addresses from Clerk");
    return {
      authenticated: true,
      userId,
      verifiedMember: false,
      role: null,
      organizationDomain: null,
      message: "We could not verify your account email right now. Please try again.",
      verificationUnavailable: true,
    };
  }

  if (verifiedEmails.length === 0) {
    return {
      authenticated: true,
      userId,
      verifiedMember: false,
      role: null,
      organizationDomain: null,
      message: "Verify your partner email address on your account before submitting an event.",
    };
  }

  const lookupModeratorRole = deps.lookupModeratorRole ?? defaultLookupModeratorRole;
  const apiKey = (process.env.GROUPS_IO_API_KEY ?? "").trim();
  const hasGroupsIo = deps.hasGroupsIoConfig ? deps.hasGroupsIoConfig() : Boolean(apiKey);

  let groupId: number | null = null;
  let groupsIoUnavailable = !hasGroupsIo;

  const lookupGroupsIoRole =
    deps.lookupGroupsIoRole ??
    (async (email: string): Promise<AppRole | null> => {
      if (!apiKey) return null;
      if (groupId === null) {
        groupId = await resolveGroupsIoGroupId(pool, apiKey);
      }
      if (!groupId) {
        groupsIoUnavailable = true;
        return null;
      }
      return lookupGroupsIoMemberRole({
        apiKey,
        groupId,
        email,
      });
    });

  let matchedRole: PartnerRole = null;
  let matchedDomain: string | null = null;

  for (const email of verifiedEmails) {
    const domain = extractEmailDomain(email);
    if (!domain) continue;

    let emailRole: PartnerRole = null;
    try {
      const dbModRole = await lookupModeratorRole(pool, email);
      emailRole = higherRole(emailRole, dbModRole);
    } catch (err) {
      logger.error({ err }, "Failed to check moderators table");
    }

    if (hasGroupsIo) {
      try {
        const gioRole = await lookupGroupsIoRole(email);
        emailRole = higherRole(emailRole, gioRole);
      } catch (err) {
        groupsIoUnavailable = true;
        logger.error({ err }, "Groups.io member role lookup failed");
      }
    }

    if (emailRole) {
      if (!matchedRole || ROLE_RANK[emailRole] > ROLE_RANK[matchedRole]) {
        matchedRole = emailRole;
        matchedDomain = domain;
      }
    }
  }

  if (matchedRole && matchedDomain) {
    return {
      authenticated: true,
      userId,
      verifiedMember: true,
      role: matchedRole,
      organizationDomain: matchedDomain,
      message: isModeratorRole(matchedRole)
        ? "Verified Groups.io partner moderator."
        : "Verified Groups.io partner member.",
    };
  }

  if (groupsIoUnavailable) {
    return {
      authenticated: true,
      userId,
      verifiedMember: false,
      role: null,
      organizationDomain: null,
      message:
        "Groups.io membership verification is temporarily unavailable. Try again shortly or contact a moderator.",
      verificationUnavailable: true,
    };
  }

  return {
    authenticated: true,
    userId,
    verifiedMember: false,
    role: null,
    organizationDomain: null,
    message:
      "Your signed-in email address is not an active member of the Free Tax Prep Roundtable Groups.io group. Sign in with the email address subscribed to Groups.io.",
  };
}
