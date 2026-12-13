import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { findPublishedGuide, guidePageTitle } from "@/guides/find-published-guide";
import { PrintGuideView } from "@/page-parts/print-guide-view";
import { loadSamplePublicSiteContent } from "@/site-content/sample-site-content";

type PrintPageProps = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return loadSamplePublicSiteContent().guides.map((guide) => ({ slug: guide.slug }));
}

export async function generateMetadata({ params }: PrintPageProps): Promise<Metadata> {
  return { title: await guidePageTitle((await params).slug, "Print: ") };
}

export default async function DemoPrintGuidePage({ params }: PrintPageProps) {
  const { content, guide } = await findPublishedGuide((await params).slug);
  if (!guide) notFound();
  return <PrintGuideView guide={guide} contentAsOf={content.contentAsOf} />;
}
