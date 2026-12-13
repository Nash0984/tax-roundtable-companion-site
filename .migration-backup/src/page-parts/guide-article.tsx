import { formatCalendarDate, formatMonthAndYear } from "@/dates/format-dates";
import { isStaticExportBuild } from "@/site-content/load-site-content";
import type { Guide, GuideBlock } from "@/site-content/site-content-types";
import { ROUNDTABLE_DISCUSSION_URL } from "@/site-settings/site-settings";
import { Icon } from "./icons";
import { ExternalLink, InlineText } from "./inline-text";

export function GuideMeta({ guide }: { guide: Guide }) {
  return (
    <ul className="meta">
      <li>
        <Icon name="calendar" />
        <span>Tax year {guide.taxYear} returns</span>
      </li>
      {guide.lastReviewedOn ? (
        <li>
          <Icon name="check-circle" />
          <span>Last reviewed {formatCalendarDate(guide.lastReviewedOn)}</span>
        </li>
      ) : null}
      {guide.nextReviewOn ? (
        <li>
          <Icon name="clock" />
          <span>Next review: {formatMonthAndYear(guide.nextReviewOn)}, when the new Pub 4012 comes out</span>
        </li>
      ) : null}
    </ul>
  );
}

/** Shown when a guide is past its review date, or an IRS source it cites has changed. */
export function GuideReviewNotices({ guide }: { guide: Guide }) {
  return (
    <>
      {guide.reviewDue ? (
        <div className="alert alert-warn" role="region" aria-label="Review notice">
          <p>
            <strong>This guide is due for its yearly review.</strong> Check the IRS sources below before you rely on it.
          </p>
        </div>
      ) : null}
      {guide.sourceChangedUrls.length > 0 ? (
        <div className="alert alert-warn" role="region" aria-label="Source change notice">
          <p>
            <strong>An IRS source this guide cites has changed since the last review.</strong> A moderator is checking it. Use the
            primary sources below for the newest text.
          </p>
        </div>
      ) : null}
    </>
  );
}

export function GuideBlockView({ block }: { block: GuideBlock }) {
  if (block.kind === "paragraph") {
    return (
      <p>
        <InlineText text={block.text} />
      </p>
    );
  }
  if (block.kind === "steps") {
    return (
      <ol className="steps" role="list">
        {block.items.map((item) => (
          <li key={item}>
            <InlineText text={item} />
          </li>
        ))}
      </ol>
    );
  }
  return (
    <table className="limits">
      <caption className="sr-only">{block.caption}</caption>
      <thead>
        <tr>
          {block.columns.map((column) => (
            <th scope="col" key={column}>
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {block.rows.map((row) => (
          <tr key={row.join("|")}>
            {row.map((cell, index) => (
              <td key={`${index}-${cell}`}>
                <InlineText text={cell} />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function GuideSummary({ guide }: { guide: Guide }) {
  return (
    <div className="summary">
      <dl>
        <div className="row short">
          <dt>Short answer</dt>
          <dd>
            <InlineText text={guide.shortAnswer} />
          </dd>
        </div>
        <div className="row">
          <dt>Scope</dt>
          <dd>
            <InlineText text={guide.scope} />
          </dd>
        </div>
        <div className="row">
          <dt>IRS source</dt>
          <dd>
            <InlineText text={guide.sourceLine} />
          </dd>
        </div>
        <div className="row">
          <dt>What this means at your site</dt>
          <dd>
            <InlineText text={guide.atYourSite} />
          </dd>
        </div>
      </dl>
      {guide.options && guide.options.length > 0 ? (
        <>
          <h2 className="opts-h">{guide.optionsHeading || "Options"}</h2>
          <div className="opts">
            {guide.options.map((option) => (
              <div className="opt" key={option.title}>
                <h3>
                  <InlineText text={option.title} />
                </h3>
                <dl>
                  <dt>Best for</dt>
                  <dd>
                    <InlineText text={option.bestFor} />
                  </dd>
                  <dt>What to do</dt>
                  <dd>
                    <InlineText text={option.whatToDo} />
                  </dd>
                  <dt>Downside</dt>
                  <dd>
                    <InlineText text={option.downside} />
                  </dd>
                </dl>
              </div>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

export function GuideSources({ guide }: { guide: Guide }) {
  return (
    <ul className="sources">
      {guide.sources.map((source) => (
        <li key={source.url + source.label}>
          <ExternalLink href={source.url}>{source.label}</ExternalLink>
          <span className="why">
            <InlineText text={source.why} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * "Was this guide helpful?" Each answer adds one to a Yes or No count on the guide.
 * Nothing else is stored: no IP address, no cookie and no free text.
 */
export function HelpfulQuestion({ guide }: { guide: Guide }) {
  return (
    <div className="helpful" id="helpful">
      <form className="js-helpful-form" method="post" action={isStaticExportBuild() ? undefined : `/api/guides/${guide.slug}/helpful/`} data-guide-slug={guide.slug}>
        <h2 id="helpful-heading">Was this guide helpful?</h2>
        <div className="btn-row" role="group" aria-labelledby="helpful-heading">
          <button className="btn btn-outline" type="submit" name="answer" value="yes" aria-pressed="false">
            Yes
          </button>
          <button className="btn btn-outline" type="submit" name="answer" value="no" aria-pressed="false">
            No
          </button>
        </div>
        <p className="thanks js-thanks" role="status" aria-live="polite" />
      </form>
      {/* Shown after an answer is sent without JavaScript: the server sends readers to #helpful-thanks. */}
      <p className="thanks helpful-thanks-note" id="helpful-thanks" tabIndex={-1}>
        Thanks. We count answers, not names.
      </p>
      <p className="thanks helpful-thanks-note" id="helpful-not-counted" tabIndex={-1}>
        Your answer was not counted. Try again in a few minutes.
      </p>
      <p>
        Something missing? <ExternalLink href={ROUNDTABLE_DISCUSSION_URL}>Ask other volunteers on Groups.io</ExternalLink>
      </p>
    </div>
  );
}
