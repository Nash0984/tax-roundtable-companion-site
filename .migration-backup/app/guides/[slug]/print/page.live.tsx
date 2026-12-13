import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { findPublishedGuide, guidePageTitle } from "@/guides/find-published-guide";
import { PrintGuideView } from "@/page-parts/print-guide-view";

type PrintPageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PrintPageProps): Promise<Metadata> {
  await connection();
  return { title: await guidePageTitle((await params).slug, "Print: ") };
}

export default async function LivePrintGuidePage({ params }: PrintPageProps) {
  await connection();
  const { content, guide } = await findPublishedGuide((await params).slug);
  if (!guide) notFound();
  return <PrintGuideView guide={guide} contentAsOf={content.contentAsOf} />;
}
