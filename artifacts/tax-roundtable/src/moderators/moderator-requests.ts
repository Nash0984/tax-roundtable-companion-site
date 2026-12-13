import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { forgetCachedPublicContent } from "@/site-content/load-site-content";
import { MODERATOR_SESSION_COOKIE, checkModeratorSession, type Moderator } from "./moderator-session";

// Shared checks for every moderator action (the POST routes under /api/moderator/).

/**
 * Refuses requests sent from another website. Browsers always send an Origin header on POST;
 * it must match this site's own address. Together with the SameSite=Strict session cookie,
 * this blocks cross-site request forgery.
 */
export function comesFromThisSite(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const allowed = process.env.SITE_ORIGIN;
  if (allowed) return origin === allowed;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function requireModerator(request: Request): Promise<Moderator | NextResponse> {
  if (!comesFromThisSite(request)) return new NextResponse("That request did not come from this site. Reload the page and try again.", { status: 403 });
  const sessionCookie = (await cookies()).get(MODERATOR_SESSION_COOKIE)?.value;
  const check = await checkModeratorSession(sessionCookie);
  if (check.kind !== "signed-in") return new NextResponse("Your sign-in has ended. Sign in again.", { status: 401 });
  return check.moderator;
}

/**
 * Sends the browser to a page on this site. The Location header holds only the path, so the
 * browser stays on the address it used, and a forged Host header cannot send it elsewhere.
 */
export function redirectToSitePage(path: string): NextResponse {
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\")) throw new Error("Redirects must stay on this site.");
  return new NextResponse(null, { status: 303, headers: { Location: path } });
}

/**
 * Sends the moderator back to the desk with one of the fixed result messages. Every moderator
 * action ends here, so the public pages also read fresh content on their next view.
 */
export function backToModeratorDesk(result: string): NextResponse {
  forgetCachedPublicContent();
  return redirectToSitePage(`/admin/?result=${encodeURIComponent(result)}`);
}

export function readFormText(form: FormData, name: string, maxLength = 200): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}
