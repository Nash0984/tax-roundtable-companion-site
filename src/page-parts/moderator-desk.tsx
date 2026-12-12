import { formatCalendarDate, formatMomentInSiteTimeZone, formatMonthAndYear } from "@/dates/format-dates";
import type { ModeratorDeskContent } from "@/site-content/site-content-types";
import { TOPIC_AREAS, getTopicArea } from "@/topic-areas/topic-areas";
import { ExternalLink, plainText } from "./inline-text";
import { Badge, CorrectionStatusBadge } from "./status-badges";

// Fixed result messages after a moderator action. Only these texts can appear.
export const MODERATOR_RESULTS: Record<string, { tone: "ok" | "warn"; text: string }> = {
  "sync-done": { tone: "ok", text: "Pub corrections synced from the corrections sheet." },
  "sync-failed": { tone: "warn", text: "The corrections sheet did not sync. The site still shows the saved copy." },
  "status-saved": { tone: "ok", text: "Status saved in the corrections sheet and synced to the site." },
  "status-not-found": { tone: "warn", text: "That correction is no longer in the sheet." },
  "guide-published": { tone: "ok", text: "Guide published." },
  "guide-unpublished": { tone: "ok", text: "Guide moved back to drafts." },
  "guide-not-ready": { tone: "warn", text: "This draft has no short answer or no primary source yet, so it cannot be published." },
  "guide-reviewed": { tone: "ok", text: "Guide marked reviewed. Its next review is set for October." },
  "file-uploaded": { tone: "ok", text: "The PII scan found no SSN, ITIN or EIN. This file is ready to publish." },
  "file-has-pii": { tone: "warn", text: "The PII scan found a possible SSN, ITIN or EIN. The file was not saved. Remove it before you upload again." },
  "file-not-scannable": { tone: "warn", text: "The site can only scan PDF and plain text files. The file was not saved." },
  "file-too-large": { tone: "warn", text: "Files can be up to 10 MB." },
  "file-missing-details": { tone: "warn", text: "Choose a file and enter a title." },
  "file-published": { tone: "ok", text: "File published on Files & links." },
  "outline-saved": { tone: "ok", text: "Draft outline saved. Check every point against the IRS source before you write the guide." },
  "outline-failed": { tone: "warn", text: "Workers AI did not return an outline. Try again later." },
  "action-failed": { tone: "warn", text: "That did not work. Try again later." },
};

function ActionButton({ readOnly, action, label, fields, primary = false }: { readOnly: boolean; action: string; label: string; fields: Record<string, string>; primary?: boolean }) {
  return (
    <form className="inline-form" method="post" action={readOnly ? undefined : action}>
      {Object.entries(fields).map(([name, value]) => (
        <input type="hidden" name={name} value={value} key={name} />
      ))}
      <button className={primary ? "btn" : "btn btn-outline"} type="submit" disabled={readOnly}>
        {label}
      </button>
    </form>
  );
}

export function ModeratorDesk({ desk, readOnly, result }: { desk: ModeratorDeskContent; readOnly: boolean; result: string }) {
  const outcome = MODERATOR_RESULTS[result];
  const signals = TOPIC_AREAS.map((topic) => desk.topicSignals.find((row) => row.topicArea === topic.id) ?? { topicArea: topic.id, messages: 0, formsAndPublicationsNamed: 0, possibleGuideErrors: 0 });

  return (
    <div className="wrap page">
      <div className="head-row">
        <h1 style={{ margin: 0 }}>Moderator desk</h1>
        {readOnly ? <Badge tone="gray">Read-only sample</Badge> : <Badge tone="gray">{`Signed in as ${desk.moderatorEmail}`}</Badge>}
      </div>
      <div className="alert alert-info">
        <p>This site stores no message text and no names. The topic reader reads each list message, counts its topic, then discards the message.</p>
      </div>
      {readOnly ? (
        <div className="alert alert-warn">
          <p>
            <strong>This is a sample of the moderator desk.</strong> It shows sample content, and its buttons do nothing. On the live site,
            moderators sign in with Google first.
          </p>
        </div>
      ) : null}
      {outcome ? (
        <div className={`alert alert-${outcome.tone}`} role="status">
          <p>
            <strong>{outcome.text}</strong>
          </p>
        </div>
      ) : null}

      <div className="grid grid-2">
        <section className="card panel" aria-labelledby="desk-corrections">
          <h2 id="desk-corrections">Pub corrections to check</h2>
          <div className="desk-actions">
            <ActionButton readOnly={readOnly} action="/api/moderator/corrections/sync/" label="Sync now" fields={{}} />
            {desk.correctionsSheetUrl ? <ExternalLink href={desk.correctionsSheetUrl}>Open the corrections sheet</ExternalLink> : null}
          </div>
          <p className="small muted">
            {desk.correctionsSync.lastSuccessAt ? `Last synced ${formatMomentInSiteTimeZone(desk.correctionsSync.lastSuccessAt)}.` : "Not synced yet."}
            {desk.correctionsSync.lastAttemptSucceeded ? "" : " The last sync did not work."}
          </p>
          {desk.corrections.length === 0 ? <p>No corrections in the sheet.</p> : null}
          <ul className="alist">
            {desk.corrections.map((correction) => (
              <li key={correction.id}>
                <p style={{ margin: "0 0 8px" }}>
                  <span className="mono">{correction.publication}</span> {correction.page}: {plainText(correction.whatIsWrong) || "No description yet."}
                </p>
                <CorrectionStatusBadge status={correction.status} />{" "}
                <span className="small muted">
                  {correction.verifiedOn ? `Verified ${formatCalendarDate(correction.verifiedOn)}` : "Not yet verified"}
                  {correction.status !== "Verified" && !correction.showOnSite ? ". Not shown on the site" : ""}
                  {correction.reportedBy ? `. From ${correction.reportedBy}` : ""}
                </span>
                <div className="acts">
                  <ActionButton
                    readOnly={readOnly || correction.status !== "Reported"}
                    action="/api/moderator/corrections/status/"
                    label="Mark source checked"
                    fields={{ correctionId: correction.id, status: "Source checked" }}
                  />
                  <ActionButton
                    readOnly={readOnly || correction.status === "Verified"}
                    action="/api/moderator/corrections/status/"
                    label="Mark verified"
                    fields={{ correctionId: correction.id, status: "Verified" }}
                    primary
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="card panel" aria-labelledby="desk-drafts">
          <h2 id="desk-drafts">Guide drafts</h2>
          {desk.drafts.length === 0 ? <p>No drafts.</p> : null}
          <ul className="alist">
            {desk.drafts.map((guide) => (
              <li key={guide.slug}>
                <p style={{ margin: "0 0 8px" }}>{guide.title}</p>
                <Badge tone="gray">Draft</Badge> <span className="small muted">{getTopicArea(guide.topicArea).name}</span>
                <div className="acts">
                  <ActionButton readOnly={readOnly} action="/api/moderator/guides/publish/" label="Publish" fields={{ slug: guide.slug, action: "publish" }} primary />
                </div>
              </li>
            ))}
          </ul>
          <h3 className="stack-gap">Guide ideas from list activity</h3>
          {desk.suggestions.length === 0 ? <p>No guide ideas right now. The topic reader adds one when a topic gets busy.</p> : null}
          <ul className="alist">
            {desk.suggestions.map((suggestion) => (
              <li key={suggestion.id}>
                <p style={{ margin: "0 0 4px" }}>
                  {getTopicArea(suggestion.topicArea).name}: {suggestion.messageCount} messages in {formatMonthAndYear(suggestion.month)}
                </p>
                <span className="small muted">
                  {suggestion.topSubTags.length > 0 ? `Common sub-topics: ${suggestion.topSubTags.join(", ")}. ` : ""}
                  {suggestion.namedReferences.length > 0 ? `Named most: ${suggestion.namedReferences.join(", ")}.` : ""}
                </span>
                {suggestion.draftOutline ? <p className="outline">{suggestion.draftOutline}</p> : null}
                <div className="acts">
                  <ActionButton
                    readOnly={readOnly}
                    action="/api/moderator/guide-suggestions/draft-help/"
                    label={suggestion.draftOutline ? "Get a new draft outline" : "Get a draft outline"}
                    fields={{ suggestionId: suggestion.id }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="card panel stack-gap" aria-labelledby="desk-review">
        <h2 id="desk-review">Guides to review</h2>
        {desk.guidesNeedingReview.length === 0 ? <p>No guides need review right now.</p> : null}
        <ul className="alist">
          {desk.guidesNeedingReview.map((guide) => (
            <li key={guide.slug}>
              <p style={{ margin: "0 0 4px" }}>
                <a href={`/guides/${guide.slug}/`}>{guide.title}</a>
              </p>
              <span className="small muted">
                {guide.reviewDue ? `Review was due ${formatMonthAndYear(guide.nextReviewOn)}. ` : ""}
                {guide.sourceChangedUrls.length > 0 ? `Changed IRS sources: ${guide.sourceChangedUrls.join(", ")}` : ""}
              </span>
              <div className="acts">
                <ActionButton readOnly={readOnly} action="/api/moderator/guides/mark-reviewed/" label="Mark reviewed" fields={{ slug: guide.slug }} primary />
                <ActionButton readOnly={readOnly} action="/api/moderator/guides/publish/" label="Move back to drafts" fields={{ slug: guide.slug, action: "unpublish" }} />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="card panel stack-gap" aria-labelledby="desk-activity">
        <div className="head-row">
          <h2 id="desk-activity">List activity by topic, {formatMonthAndYear(desk.topicSignalsMonth)}</h2>
          {desk.isSample ? <Badge tone="gold">Sample counts</Badge> : null}
        </div>
        <div className="tbl-wrap">
          <table className="tbl stack tbl-zebra">
            <caption>{desk.isSample ? "Sample counts for the demo copy. Not real data." : "Counts only. No message text is stored."}</caption>
            <thead>
              <tr>
                <th scope="col">Topic area</th>
                <th scope="col">Messages this month</th>
                <th scope="col">Forms and publications named</th>
                <th scope="col">Possible guide errors</th>
              </tr>
            </thead>
            <tbody>
              {signals.map((row) => (
                <tr key={row.topicArea}>
                  <th scope="row" data-label="Topic area" style={{ fontWeight: 400 }}>
                    {getTopicArea(row.topicArea).name}
                  </th>
                  <td className="num" data-label="Messages this month">
                    {row.messages}
                  </td>
                  <td className="num" data-label="Forms and publications named">
                    {row.formsAndPublicationsNamed}
                  </td>
                  <td className="num" data-label="Possible guide errors">
                    {row.possibleGuideErrors}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card panel stack-gap" aria-labelledby="desk-helpful">
        <h2 id="desk-helpful">Was this guide helpful?</h2>
        <div className="tbl-wrap">
          <table className="tbl stack">
            <caption>Yes and No answers for each published guide. Only counts are stored.</caption>
            <thead>
              <tr>
                <th scope="col">Guide</th>
                <th scope="col">Yes</th>
                <th scope="col">No</th>
              </tr>
            </thead>
            <tbody>
              {desk.publishedGuides.map((guide) => (
                <tr key={guide.slug}>
                  <th scope="row" data-label="Guide" style={{ fontWeight: 400 }}>
                    {guide.title}
                  </th>
                  <td className="num" data-label="Yes">
                    {guide.helpful.yes}
                  </td>
                  <td className="num" data-label="No">
                    {guide.helpful.no}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card panel stack-gap" aria-labelledby="desk-upload">
        <h2 id="desk-upload">Upload a file</h2>
        <p>The site scans each file for PII (personally identifiable information), such as an SSN, before it saves the file. Files must be PDF or plain text, up to 10 MB.</p>
        <form method="post" action={readOnly ? undefined : "/api/moderator/files/upload/"} encType="multipart/form-data">
          <div className="grid grid-2">
            <div className="field">
              <label className="label" htmlFor="upload-title">
                Title
              </label>
              <input className="input" id="upload-title" name="title" type="text" maxLength={120} required disabled={readOnly} />
            </div>
            <div className="field">
              <label className="label" htmlFor="upload-tag">
                Tag
              </label>
              <select className="input" id="upload-tag" name="tag" disabled={readOnly}>
                <option>Evergreen</option>
                <option>Prior tax year</option>
                <option>Coordinator example</option>
              </select>
            </div>
          </div>
          <div className="field">
            <label className="label" htmlFor="upload-note">
              Note (optional)
            </label>
            <input className="input" id="upload-note" name="note" type="text" maxLength={80} aria-describedby="upload-note-hint" disabled={readOnly} />
            <p className="hint" id="upload-note-hint">
              For example, Rev. Nov 2024 or Tax year 2024.
            </p>
          </div>
          <div className="field">
            <label className="label" htmlFor="upload-file">
              File to upload
            </label>
            <input className="file-input" id="upload-file" name="file" type="file" accept=".pdf,.txt,.csv,.md,application/pdf,text/plain,text/csv,text/markdown" required disabled={readOnly} />
          </div>
          <button className="btn" type="submit" disabled={readOnly}>
            Scan and save file
          </button>
        </form>
        {desk.unpublishedFiles.length > 0 ? (
          <>
            <h3 className="stack-gap">Files ready to publish</h3>
            <ul className="alist">
              {desk.unpublishedFiles.map((file) => (
                <li key={file.id}>
                  <p style={{ margin: "0 0 4px" }}>{file.title}</p>
                  <span className="small muted">
                    {file.tag}. {file.piiScanResult}
                  </span>
                  <div className="acts">
                    <ActionButton readOnly={readOnly} action="/api/moderator/files/publish/" label="Publish file" fields={{ fileId: file.id }} primary />
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </section>

      {readOnly ? null : (
        <form className="stack-gap" method="post" action="/api/moderator-session/sign-out/">
          <button className="btn btn-outline" type="submit">
            Sign out
          </button>
        </form>
      )}
    </div>
  );
}
