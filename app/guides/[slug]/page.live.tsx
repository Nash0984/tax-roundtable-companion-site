import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { findPublishedGuide, guidePageTitle } from "@/guides/find-published-guide";
import { GuidePageView } from "@/page-parts/guide-page-view";

// The live site's guide page, rendered for each request so it always shows the stored guide.
// (The demo copy uses page.demo.tsx instead; next.config.ts picks one by file ending.)

type GuidePageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: GuidePageProps): Promise<Metadata> {
  await connection();
  return { title: await guidePageTitle((await params).slug) };
}

export default async function LiveGuidePage({ params }: GuidePageProps) {
  await connection();
  const { content, guide } = await findPublishedGuide((await params).slug);
  if (!guide) notFound();
  return <GuidePageView guide={guide} contentAsOf={content.contentAsOf} />;
}
