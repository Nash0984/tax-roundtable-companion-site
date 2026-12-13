import type { Metadata } from "next";
import { formatCalendarDate, formatMomentInSiteTimeZone } from "@/dates/format-dates";
import { ExternalLink, InlineText } from "@/page-parts/inline-text";
import { Breadcrumbs, SitePage } from "@/page-parts/site-page";
import { CorrectionStatusBadge } from "@/page-parts/status-badges";
import { readPageQuery, type PageSearchParams } from "@/page-requests/read-page-query";
import { isStaticExportBuild, loadPublicSiteContent } from "@/site-content/load-site-content";
import { SECTION_NAMES } from "@/site-settings/site-settings";

export const metadata: Metadata = { title: SECTION_NAMES.corrections };

// Messages shown after the report form is sent without JavaScript. The page only shows
// these fixed messages, never text from the address bar.
const REPORT_RESULTS: Record<string, { tone: "ok" | "warn"; text: string }> = {
  sent: { tone: "ok", text: "Thanks. A moderator will check this against the IRS source." },
  "personal-details": { tone: "warn", text: "This looks like an SSN, ITIN, EIN, email address or phone number. Remove it and send the form again." },
  "missing-details": { tone: "warn", text: "Enter which Pub and what is wrong." },
  "not-sent": { tone: "warn", text: "Your correction was not sent. Try again in a few minutes." },
  "too-many": { tone: "warn", text: "Several reports came from you in a short time. Try again in a few minutes." },
};

export default async function PubCorrectionsPage({ searchParams }: { searchParams: PageSearchParams }) {
  const [content, query] = await Promise.all([loadPublicSiteContent(), readPageQuery(searchParams)]);
  const sync = content.correctionsSync;
  const asOf = sync.lastSuccessAt ? formatCalendarDate(sync.lastSuccessAt.slice(0, 10)) : formatCalendarDate(content.contentAsOf);
  const reportResult = REPORT_RESULTS[query.get("report") ?? ""];

  return (
    <SitePage section="errata" contentAsOf={content.contentAsOf}>
      <div className="wrap page">
        <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: SECTION_NAMES.corrections }]} />
        <h1>{SECTION_NAMES.corrections}</h1>
        <p className="lead">Check whether a page in an IRS training pub, such as Pub 4012, is wrong before you rely on it.</p>
        <p>Volunteers report errors. A moderator checks each one against the IRS source before marking it Verified.</p>
        <p>
          <a className="btn btn-outline" href="#report-correction" data-open-report="">
            Report a Pub error
          </a>
        </p>
        {!sync.lastAttemptSucceeded && sync.lastSuccessAt ? (
          <div className="alert alert-warn">
            <p>
              <strong>This list may be out of date.</strong> It is a saved copy from {formatMomentInSiteTimeZone(sync.lastSuccessAt)}, because
              the corrections list could not refresh.
            </p>
          </div>
        ) : null}
        {content.corrections.length > 0 ? (
          <div className="tbl-wrap">
            <table className="tbl stack">
              <caption>Known errors in IRS training pubs, as of {asOf}</caption>
              <thead>
                <tr>
                  <th scope="col">Pub and page</th>
                  <th scope="col">What is wrong</th>
                  <th scope="col">Do this instead</th>
                  <th scope="col">Status</th>
                  <th scope="col">Verified on</th>
                  <th scope="col">IRS source</th>
                  <th scope="col">
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {content.corrections.map((correction) => (
                  <tr key={correction.id} data-correction="" data-search-text={`${correction.publication} ${correction.page} ${correction.alsoAffects} ${correction.whatIsWrong} ${correction.whatToDoInstead}`}>
                    <td data-label="Pub and page">
                      <span className="mono">{correction.publication}</span> {correction.page}
                      {correction.alsoAffects ? ` ${correction.alsoAffects}` : ""}
                    </td>
                    <td data-label="What is wrong">
                      <InlineText text={correction.whatIsWrong} />
                    </td>
                    <td data-label="Do this instead">
                      <InlineText text={correction.whatToDoInstead} />
                      {correction.relatedGuideSlug ? (
                        <>
                          {" "}
                          <a href={`/guides/${correction.relatedGuideSlug}/`}>Read the guide</a>
                        </>
                      ) : null}
                    </td>
                    <td data-label="Status">
                      <CorrectionStatusBadge status={correction.status} />
                    </td>
                    <td data-label="Verified on">{correction.verifiedOn ? formatCalendarDate(correction.verifiedOn) : "Not yet verified"}</td>
                    <td data-label="IRS source">
                      <ul className="srcs">
                        {correction.primarySources.map((source) => (
                          <li key={source.url + source.label}>
                            <ExternalLink href={source.url}>{source.label}</ExternalLink>
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td data-label="Action">
                      <a
                        className="btn btn-outline btn-sm"
                        href="#report-correction"
                        data-open-report=""
                        data-report-publication={correction.publication}
                        data-report-page={correction.page}
                      >
                        Report a correction
                        <span className="sr-only">
                          {" "}
                          for {correction.publication} {correction.page}
                        </span>
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="card">
            <p>No Pub corrections are verified yet. If a page in an IRS training pub looks wrong, report it below.</p>
          </div>
        )}

        <div className="formbox js-report-box" id="report-correction">
          <h2 id="report-heading" tabIndex={-1}>
            Report a correction
          </h2>
          <div className="js-report-result" role="status">
            {reportResult ? (
              <div className={`alert alert-${reportResult.tone}`}>
                <p>
                  <strong>{reportResult.text}</strong>
                </p>
              </div>
            ) : null}
          </div>
          <form className="js-report-form" method="post" action={isStaticExportBuild() ? undefined : "/api/corrections/report/"} noValidate>
            <div className="grid grid-2">
              <div className="field">
                <label className="label" htmlFor="report-publication">
                  Which Pub?
                </label>
                <input className="input" id="report-publication" name="publication" type="text" autoComplete="off" maxLength={120} required aria-describedby="report-publication-hint" />
                <p className="hint" id="report-publication-hint">
                  For example, Pub 4012.
                </p>
              </div>
              <div className="field">
                <label className="label" htmlFor="report-page">
                  Page or tab
                </label>
                <input className="input" id="report-page" name="page" type="text" autoComplete="off" maxLength={40} aria-describedby="report-page-hint" />
                <p className="hint" id="report-page-hint">
                  For example, C-3.
                </p>
              </div>
            </div>
            <div className="field">
              <label className="label" htmlFor="report-what-is-wrong">
                What does the Pub get wrong?
              </label>
              <textarea className="input" id="report-what-is-wrong" name="whatIsWrong" maxLength={1500} required aria-describedby="report-what-is-wrong-hint" />
              <p className="hint" id="report-what-is-wrong-hint">
                Describe the error only. Never include taxpayer names, SSNs or ITINs.
              </p>
            </div>
            <div className="field">
              <label className="label" htmlFor="report-source-link">
                IRS source (optional)
              </label>
              <input
                className="input"
                id="report-source-link"
                name="sourceLink"
                type="url"
                inputMode="url"
                autoComplete="off"
                maxLength={500}
                aria-describedby="report-source-link-hint"
              />
              <p className="hint" id="report-source-link-hint">
                Link to the IRS page, revenue procedure or law that shows the correct figure.
              </p>
            </div>
            <div hidden aria-hidden="true">
              <label htmlFor="report-website">Leave this box empty</label>
              <input id="report-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
            </div>
            <div className="btn-row" style={{ marginBottom: 0 }}>
              <button className="btn" type="submit">
                Send correction
              </button>
              <button className="btn btn-outline js-report-cancel" type="button" hidden>
                Cancel
              </button>
            </div>
          </form>
        </div>
      </div>
    </SitePage>
  );
}
