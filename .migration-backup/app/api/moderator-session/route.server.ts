import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { comesFromThisSite } from "@/moderators/moderator-requests";
import { readJsonBody } from "@/page-requests/read-json-body";
import { MODERATOR_SESSION_COOKIE, SESSION_LENGTH_MS, startModeratorSession } from "@/moderators/moderator-session";

// Trades a Firebase ID token from Google sign-in for a moderator session cookie.
export async function POST(request: Request) {
  if (!comesFromThisSite(request)) return NextResponse.json({ result: "refused" }, { status: 403 });
  const body = await readJsonBody(request);
  if (typeof body.idToken !== "string") return NextResponse.json({ result: "invalid-token" }, { status: 400 });

  const start = await startModeratorSession(body.idToken);
  if (start.kind === "refused") return NextResponse.json({ result: start.reason }, { status: 401 });
  (await cookies()).set(MODERATOR_SESSION_COOKIE, start.cookie, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_LENGTH_MS / 1000,
  });
  return NextResponse.json({ result: "signed-in" });
}
