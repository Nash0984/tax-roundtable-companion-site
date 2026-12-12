import { NextResponse } from "next/server";
import { readHelpfulAnswer, recordHelpfulAnswer } from "@/helpful-tally/record-helpful-answer";
import { comesFromThisSite, siteAddress } from "@/moderators/moderator-requests";
import { readJsonBody } from "@/page-requests/read-json-body";
import { usesSampleContent } from "@/site-content/load-site-content";

// "Was this guide helpful?" Counts one Yes or No. Stores nothing about the person.
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!comesFromThisSite(request)) return new NextResponse(null, { status: 403 });
  if (usesSampleContent()) return new NextResponse("This copy of the site uses sample content and saves nothing.", { status: 409 });
  const wantsJson = (request.headers.get("content-type") ?? "").includes("application/json");
  const answer = readHelpfulAnswer(wantsJson ? (await readJsonBody(request)).answer : (await request.formData()).get("answer"));
  if (!answer || !/^[a-z0-9-]{1,120}$/.test(slug)) return new NextResponse(null, { status: 400 });

  const counted = await recordHelpfulAnswer(slug, answer).catch(() => false);
  if (wantsJson) return new NextResponse(null, { status: counted ? 204 : 404 });
  return NextResponse.redirect(siteAddress(`/guides/${slug}/#${counted ? "helpful-thanks" : "helpful-not-counted"}`, request), 303);
}
