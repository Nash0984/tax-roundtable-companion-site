import { getAuth } from "firebase-admin/auth";
import { getFirebaseAdminApp } from "@/google-cloud/firestore-database";
import { COLLECTIONS, getDatabase } from "@/storage/database";

// Moderators sign in with Google through Firebase Authentication. The browser trades its
// short-lived ID token for a session cookie (Firebase's documented session cookie flow).
// Every moderator page and action checks the cookie and the allowlist in "members".

export const MODERATOR_SESSION_COOKIE = "moderator_session";
export const SESSION_LENGTH_MS = 5 * 24 * 60 * 60 * 1000; // 5 days
const RECENT_SIGN_IN_MS = 5 * 60 * 1000;

export interface Moderator {
  email: string;
  uid: string;
}

export type SessionCheck = { kind: "signed-in"; moderator: Moderator } | { kind: "not-on-allowlist"; email: string } | { kind: "signed-out" };

/** The allowlist: a document in "members" whose id is the lowercase email, with active: true. */
export async function isOnModeratorAllowlist(email: string): Promise<boolean> {
  if (!email) return false;
  const member = await getDatabase().collection(COLLECTIONS.members).doc(email.toLowerCase()).get();
  return member.exists && member.get("active") === true;
}

export async function checkModeratorSession(sessionCookie: string | undefined): Promise<SessionCheck> {
  if (!sessionCookie) return { kind: "signed-out" };
  try {
    const decoded = await getAuth(getFirebaseAdminApp()).verifySessionCookie(sessionCookie, true);
    const email = decoded.email ?? "";
    if (!decoded.email_verified || !(await isOnModeratorAllowlist(email))) return { kind: "not-on-allowlist", email };
    return { kind: "signed-in", moderator: { email, uid: decoded.uid } };
  } catch {
    return { kind: "signed-out" };
  }
}

export type SessionStart = { kind: "started"; cookie: string } | { kind: "refused"; reason: "not-on-allowlist" | "sign-in-too-old" | "invalid-token" };

export async function startModeratorSession(idToken: string, now = Date.now()): Promise<SessionStart> {
  const auth = getAuth(getFirebaseAdminApp());
  try {
    const decoded = await auth.verifyIdToken(idToken, true);
    if (now - decoded.auth_time * 1000 > RECENT_SIGN_IN_MS) return { kind: "refused", reason: "sign-in-too-old" };
    if (!decoded.email || !decoded.email_verified || !(await isOnModeratorAllowlist(decoded.email))) {
      return { kind: "refused", reason: "not-on-allowlist" };
    }
    const cookie = await auth.createSessionCookie(idToken, { expiresIn: SESSION_LENGTH_MS });
    return { kind: "started", cookie };
  } catch {
    return { kind: "refused", reason: "invalid-token" };
  }
}

export async function endModeratorSession(sessionCookie: string | undefined): Promise<void> {
  if (!sessionCookie) return;
  try {
    const auth = getAuth(getFirebaseAdminApp());
    const decoded = await auth.verifySessionCookie(sessionCookie);
    await auth.revokeRefreshTokens(decoded.sub);
  } catch {
    // The cookie was already invalid. Clearing it is enough.
  }
}
