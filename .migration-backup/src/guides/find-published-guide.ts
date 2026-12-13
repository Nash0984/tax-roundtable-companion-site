import { loadPublicSiteContent } from "@/site-content/load-site-content";

export async function findPublishedGuide(slug: string) {
  const content = await loadPublicSiteContent();
  return { content, guide: content.guides.find((candidate) => candidate.slug === slug) };
}

export async function guidePageTitle(slug: string, prefix = ""): Promise<string> {
  const { guide } = await findPublishedGuide(slug);
  return guide ? `${prefix}${guide.title}` : "Guide not found";
}
