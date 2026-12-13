import { formatCalendarDate } from "@/dates/format-dates";
import type { Guide } from "@/site-content/site-content-types";
import { getTopicArea } from "@/topic-areas/topic-areas";
import { plainText } from "./inline-text";

/** Words a search can match for a guide. Used by the server and stored on the card for the browser. */
export function guideSearchText(guide: Guide): string {
  return [guide.title, guide.summary, guide.shortAnswer, guide.references.join(" "), getTopicArea(guide.topicArea).name, guide.keywords.join(" ")]
    .map(plainText)
    .join(" ");
}

export function GuideStamp({ guide }: { guide: Guide }) {
  return (
    <ul className="meta meta-sm">
      <li>Tax year {guide.taxYear} returns</li>
      {guide.lastReviewedOn ? <li>Last reviewed {formatCalendarDate(guide.lastReviewedOn)}</li> : null}
    </ul>
  );
}

/** A guide in a list. The data attributes let the browser filter the list without a server. */
export function GuideCard({ guide, hidden = false, headingLevel = 3 }: { guide: Guide; hidden?: boolean; headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <li
      className="card gcard"
      hidden={hidden}
      data-guide-card=""
      data-tax-year={guide.taxYear}
      data-topic={guide.topicArea}
      data-references={JSON.stringify(guide.references)}
      data-starter-sets={JSON.stringify(guide.starterSets)}
      data-search-text={guideSearchText(guide)}
    >
      <Heading>
        <a href={`/guides/${guide.slug}/`}>{guide.title}</a>
      </Heading>
      <GuideStamp guide={guide} />
      <p>{plainText(guide.summary)}</p>
      <p className="refs">
        {guide.references.map((reference) => (
          <span className="ref" key={reference}>
            {reference}
          </span>
        ))}
      </p>
    </li>
  );
}
