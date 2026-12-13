import { NextResponse } from "next/server";
import { readHelpfulAnswer, recordHelpfulAnswer } from "@/helpful-tally/record-helpful-answer";
import { comesFromThisSite, redirectToSitePage } from "@/moderators/moderator-requests";
import { helpfulAnswerLimiter, senderAddress } from "@/page-requests/limit-requests";
import { readFormFields } from "@/page-requests/read-json-body";
import { usesSampleContent } from "@/site-content/load-site-content";

// "Was this guide helpful?" Counts one Yes or No. Stores nothing about the person.
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!comesFromThisSite(request)) return new NextResponse(null, { status: 403 });
  if (usesSampleContent()) return new NextResponse("This copy of the site uses sample content and saves nothing.", { status: 409 });
  const wantsJson = (request.headers.get("content-type") ?? "").includes("application/json");
  const fields = await readFormFields(request, 1_000);
  if (fields === "too-large") return new NextResponse(null, { status: 413 });
  const answer = readHelpfulAnswer(fields.answer);
  if (!answer || !/^[a-z0-9-]{1,120}$/.test(slug)) return new NextResponse(null, { status: 400 });
  if (!helpfulAnswerLimiter.allow(senderAddress(request))) return wantsJson ? new NextResponse(null, { status: 429 }) : redirectToSitePage(`/guides/${slug}/#helpful-not-counted`);

  const counted = await recordHelpfulAnswer(slug, answer).catch(() => false);
  if (wantsJson) return new NextResponse(null, { status: counted ? 204 : 404 });
  return redirectToSitePage(`/guides/${slug}/#${counted ? "helpful-thanks" : "helpful-not-counted"}`);
}
