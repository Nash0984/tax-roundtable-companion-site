import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { comesFromThisSite, siteAddress } from "@/moderators/moderator-requests";
import { MODERATOR_SESSION_COOKIE, endModeratorSession } from "@/moderators/moderator-session";

export async function POST(request: Request) {
  if (!comesFromThisSite(request)) return new NextResponse(null, { status: 403 });
  const jar = await cookies();
  await endModeratorSession(jar.get(MODERATOR_SESSION_COOKIE)?.value);
  jar.delete(MODERATOR_SESSION_COOKIE);
  return NextResponse.redirect(siteAddress("/", request), 303);
}
