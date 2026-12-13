import { formatCalendarDate, formatMonthAndYear } from "@/dates/format-dates";
import type { Guide } from "@/site-content/site-content-types";
import { FOOTER_NOTICE, ROUNDTABLE_DISCUSSION_URL, SITE_NAME } from "@/site-settings/site-settings";
import { GuideBlockView } from "./guide-article";
import { plainText } from "./inline-text";
import { SitePage } from "./site-page";

/** A US Letter page that prints or saves as PDF. Links are written out so they work on paper. */
export function PrintGuideView({ guide, contentAsOf }: { guide: Guide; contentAsOf: string }) {

  return (
    <SitePage section="guides" contentAsOf={contentAsOf}>
      <div className="wrap">
        <div className="print-ctl">
          <p>
            <a href={`/guides/${guide.slug}/`}>Back to guide</a>
          </p>
          <p className="muted">To save as PDF, use your browser&apos;s Print or Share menu. This page is sized for US Letter paper.</p>
        </div>
        <article className="sheet" id="print-sheet">
          <div className="sh-top">
            <span>{SITE_NAME} | Topic guide</span>
            <span>Data as of {formatCalendarDate(contentAsOf)}</span>
          </div>
          <h1>{guide.title}</h1>
          <p>
            Tax year {guide.taxYear} returns
            {guide.lastReviewedOn ? ` | Last reviewed ${formatCalendarDate(guide.lastReviewedOn)}` : ""}
            {guide.nextReviewOn ? (
              <>
                <br />
                Next review: {formatMonthAndYear(guide.nextReviewOn)}, when the new Pub 4012 comes out
              </>
            ) : null}
          </p>
          <div className="callout">
            <p>
              <strong>Short answer:</strong> {plainText(guide.shortAnswer)}
            </p>
            <p>
              <strong>Scope:</strong> {plainText(guide.scope)}
            </p>
            <p>
              <strong>Source:</strong> {plainText(guide.sourceLine)}
            </p>
            <p>
              <strong>At your site:</strong> {plainText(guide.atYourSite)}
            </p>
          </div>
          {guide.options && guide.options.length > 0 ? (
            <>
              <h2>{guide.optionsHeading || "Options"}</h2>
              {guide.options.map((option) => (
                <p key={option.title}>
                  <strong>{plainText(option.title)}.</strong> Best for: {plainText(option.bestFor)} What to do: {plainText(option.whatToDo)}{" "}
                  Downside: {plainText(option.downside)}
                </p>
              ))}
            </>
          ) : null}
          {guide.sections.map((section) => (
            <section key={section.heading}>
              <h2>{section.heading}</h2>
              {section.blocks.map((block, index) => (
                <GuideBlockView block={block} key={index} />
              ))}
            </section>
          ))}
          <h2>Primary sources</h2>
          <ul className="steps" style={{ listStyle: "disc" }}>
            {guide.sources.map((source) => (
              <li key={source.url + source.label}>
                {source.label}: <span className="url">{source.url}</span>
              </li>
            ))}
          </ul>
          <div className="sh-foot">
            <p style={{ margin: "0 0 4px" }}>{FOOTER_NOTICE}</p>
            <p style={{ margin: 0 }}>
              Ask on Groups.io: <span className="url">{ROUNDTABLE_DISCUSSION_URL}</span>
            </p>
          </div>
        </article>
      </div>
    </SitePage>
  );
}
