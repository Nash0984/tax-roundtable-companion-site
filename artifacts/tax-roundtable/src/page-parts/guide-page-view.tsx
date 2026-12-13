import { GuideBlockView, GuideMeta, GuideReviewNotices, GuideSources, GuideSummary, HelpfulQuestion } from "./guide-article";
import { Icon } from "./icons";
import { Breadcrumbs, SitePage } from "./site-page";
import type { Guide } from "@/site-content/site-content-types";
import { SECTION_NAMES } from "@/site-settings/site-settings";
import { getTopicArea } from "@/topic-areas/topic-areas";

/** One topic guide. Used by the live route (page.live.tsx) and the demo copy route (page.demo.tsx). */
export function GuidePageView({ guide, contentAsOf }: { guide: Guide; contentAsOf: string }) {
  const topic = getTopicArea(guide.topicArea);
  return (
    <SitePage section="guides" contentAsOf={contentAsOf}>
      <article className="wrap page article">
        <Breadcrumbs
          trail={[{ label: "Home", href: "/" }, { label: SECTION_NAMES.guides, href: "/guides/" }, { label: topic.name, href: `/guides/?topic=${topic.id}&year=all` }, { label: guide.title }]}
        />
        <h1>{guide.title}</h1>
        <GuideMeta guide={guide} />
        <GuideReviewNotices guide={guide} />
        <GuideSummary guide={guide} />
        {guide.sections.map((section, sectionIndex) => (
          <section key={section.heading} aria-labelledby={`guide-section-${sectionIndex}`}>
            <h2 id={`guide-section-${sectionIndex}`}>{section.heading}</h2>
            {section.blocks.map((block, index) => (
              <GuideBlockView block={block} key={index} />
            ))}
          </section>
        ))}
        <h2>Primary sources</h2>
        <GuideSources guide={guide} />
        <div className="btn-row actions">
          <a className="btn btn-outline" href={`/guides/${guide.slug}/print/`}>
            <Icon name="print" />
            Print or save PDF
          </a>
        </div>
        <HelpfulQuestion guide={guide} />
      </article>
    </SitePage>
  );
}
