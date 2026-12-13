import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { findPublishedGuide, guidePageTitle } from "@/guides/find-published-guide";
import { GuidePageView } from "@/page-parts/guide-page-view";
import { loadSamplePublicSiteContent } from "@/site-content/sample-site-content";

// The demo copy's guide page: one HTML file per sample guide, made at build time.

type GuidePageProps = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return loadSamplePublicSiteContent().guides.map((guide) => ({ slug: guide.slug }));
}

export async function generateMetadata({ params }: GuidePageProps): Promise<Metadata> {
  return { title: await guidePageTitle((await params).slug) };
}

export default async function DemoGuidePage({ params }: GuidePageProps) {
  const { content, guide } = await findPublishedGuide((await params).slug);
  if (!guide) notFound();
  return <GuidePageView guide={guide} contentAsOf={content.contentAsOf} />;
}
