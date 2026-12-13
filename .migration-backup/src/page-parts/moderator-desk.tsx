import { formatCalendarDate, formatMomentInSiteTimeZone, formatMonthAndYear } from "@/dates/format-dates";
import type { ModeratorDeskContent } from "@/site-content/site-content-types";
import { FILE_TAG_LABELS, SECTION_NAMES } from "@/site-settings/site-settings";
import { TOPIC_AREAS, getTopicArea } from "@/topic-areas/topic-areas";
import { ExternalLink, plainText } from "./inline-text";
import { Badge, CorrectionStatusBadge } from "./status-badges";

// Fixed result messages after a moderator action. Only these texts can appear.
export const MODERATOR_RESULTS: Record<string, { tone: "ok" | "warn"; text: string }> = {
  "sync-done": { tone: "ok", text: "Pub corrections refreshed from the corrections sheet." },
  "sync-failed": { tone: "warn", text: "The corrections sheet could not be read. The site still shows the last saved copy. Try again in a few minutes." },
  "status-saved": { tone: "ok", text: "Saved in the corrections sheet. The site now shows the new status." },
  "status-not-found": { tone: "warn", text: "That correction is no longer in the sheet. Refresh the list." },
  "guide-published": { tone: "ok", text: "Guide published. Volunteers can see it now." },
  "guide-unpublished": { tone: "ok", text: "Guide moved back to drafts. Volunteers can no longer see it." },
  "guide-not-ready": { tone: "warn", text: "This guide cannot be published yet. It needs a short answer and at least one primary source." },
  "guide-reviewed": { tone: "ok", text: "Guide marked reviewed. Its next review is set for October." },
  "file-uploaded": { tone: "ok", text: "The scan found no SSN, ITIN or EIN. The file is saved and ready to publish below." },
  "file-has-pii": { tone: "warn", text: "The scan found a possible SSN, ITIN or EIN, so the file was not saved. Remove it and upload again." },
  "file-not-scannable": { tone: "warn", text: "The site can scan only PDF and plain text files. The file was not saved." },
  "file-too-large": { tone: "warn", text: "The file is over 10 MB. Upload a smaller one." },
  "file-missing-details": { tone: "warn", text: "Choose a file and enter a title." },
  "file-published": { tone: "ok", text: `File published on ${SECTION_NAMES.files}.` },
  "outline-saved": { tone: "ok", text: "Draft outline saved. Check every point against the IRS source before you write the guide." },
  "outline-failed": { tone: "warn", text: "The AI service did not return an outline. Try again in a few minutes." },
  "action-failed": { tone: "warn", text: "That did not work. Try again in a few minutes." },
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

  const todo = [
    { id: "corrections", count: desk.corrections.filter((correction) => correction.status !== "Verified").length, one: "Pub correction to check", many: "Pub corrections to check", href: "#desk-corrections" },
    { id: "drafts", count: desk.drafts.length, one: "draft guide to publish", many: "draft guides to publish", href: "#desk-drafts" },
    { id: "suggestions", count: desk.suggestions.length, one: "guide idea from the list", many: "guide ideas from the list", href: "#desk-drafts" },
    { id: "review", count: desk.guidesNeedingReview.length, one: "guide to review", many: "guides to review", href: "#desk-review" },
    { id: "files", count: desk.unpublishedFiles.length, one: "saved file to publish", many: "saved files to publish", href: "#desk-upload" },
  ].filter((item) => item.count > 0);
  return (
    <div className="wrap page">
      <div className="head-row">
        <h1 style={{ margin: 0 }}>Moderator desk</h1>
        {readOnly ? <Badge tone="gray">Read-only sample</Badge> : <Badge tone="gray">{`Signed in as ${desk.moderatorEmail}`}</Badge>}
      </div>
      <div className="alert alert-info">
        <p>The topic reader counts topics from list messages and keeps only the counts. No message text and no names are stored.</p>
      </div>
      {readOnly ? (
        <div className="alert alert-warn">
          <p>
            <strong>This is a read-only sample.</strong> The buttons do nothing. On the live site, moderators sign in with Google first.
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

      <section className="card panel stack-gap" aria-labelledby="desk-todo">
        <h2 id="desk-todo">What needs you</h2>
        {todo.length === 0 ? (
          <p>Nothing needs you right now.</p>
        ) : (
          <ul className="plain">
            {todo.map((item) => (
              <li key={item.id}>
                <a href={item.href}>
                  {item.count} {item.count === 1 ? item.one : item.many}
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className="grid grid-2">
        <section className="card panel" aria-labelledby="desk-corrections">
          <h2 id="desk-corrections">Check Pub corrections</h2>
          <div className="desk-actions">
            <ActionButton readOnly={readOnly} action="/api/moderator/corrections/sync/" label="Refresh from the sheet" fields={{}} />
            {desk.correctionsSheetUrl ? <ExternalLink href={desk.correctionsSheetUrl}>Open the corrections sheet</ExternalLink> : null}
          </div>
          <p className="small muted">
            {desk.correctionsSync.lastSuccessAt ? `Last refreshed ${formatMomentInSiteTimeZone(desk.correctionsSync.lastSuccessAt)}.` : "Not refreshed yet."}
            {desk.correctionsSync.lastAttemptSucceeded ? "" : " The last refresh did not work."}
          </p>
          {desk.corrections.length === 0 ? <p>Nothing to check. New reports from volunteers appear here after the next refresh.</p> : null}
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
                    label="I checked the IRS source"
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
          <h2 id="desk-drafts">Write and publish guides</h2>
          <h3>Drafts</h3>
          {desk.drafts.length === 0 ? <p>No drafts waiting. Start one from an idea below.</p> : null}
          <ul className="alist">
            {desk.drafts.map((guide) => (
              <li key={guide.slug}>
                <p style={{ margin: "0 0 8px" }}>{guide.title}</p>
                <Badge tone="gray">Draft</Badge> <span className="small muted">{getTopicArea(guide.topicArea).name}</span>
                <div className="acts">
                  <ActionButton readOnly={readOnly} action="/api/moderator/guides/publish/" label="Publish guide" fields={{ slug: guide.slug, action: "publish" }} primary />
                </div>
              </li>
            ))}
          </ul>
          <h3 className="stack-gap">Topics volunteers keep asking about</h3>
          {desk.suggestions.length === 0 ? <p>No ideas right now. One appears here when a topic gets busy on the list.</p> : null}
          <ul className="alist">
            {desk.suggestions.map((suggestion) => (
              <li key={suggestion.id}>
                <p style={{ margin: "0 0 4px" }}>
                  {getTopicArea(suggestion.topicArea).name}: {suggestion.messageCount} messages in {formatMonthAndYear(suggestion.month)}
                </p>
                <span className="small muted">
                  {suggestion.topSubTags.length > 0 ? `Most often about: ${suggestion.topSubTags.join(", ")}. ` : ""}
                  {suggestion.namedReferences.length > 0 ? `Forms and Pubs named most: ${suggestion.namedReferences.join(", ")}.` : ""}
                </span>
                {suggestion.draftOutline ? <p className="outline">{suggestion.draftOutline}</p> : null}
                <div className="acts">
                  <ActionButton
                    readOnly={readOnly}
                    action="/api/moderator/guide-suggestions/draft-help/"
                    label={suggestion.draftOutline ? "Draft a new outline" : "Draft an outline"}
                    fields={{ suggestionId: suggestion.id }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="card panel stack-gap" aria-labelledby="desk-review">
        <h2 id="desk-review">Keep guides current</h2>
        {desk.guidesNeedingReview.length === 0 ? <p>No guides need a review right now.</p> : null}
        <ul className="alist">
          {desk.guidesNeedingReview.map((guide) => (
            <li key={guide.slug}>
              <p style={{ margin: "0 0 4px" }}>
                <a href={`/guides/${guide.slug}/`}>{guide.title}</a>
              </p>
              <span className="small muted">
                {guide.reviewDue ? `Yearly review was due ${formatMonthAndYear(guide.nextReviewOn)}. ` : ""}
                {guide.sourceChangedUrls.length > 0 ? `IRS pages that changed: ${guide.sourceChangedUrls.join(", ")}` : ""}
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
          <h2 id="desk-activity">What volunteers are asking about, {formatMonthAndYear(desk.topicSignalsMonth)}</h2>
          {desk.isSample ? <Badge tone="gold">Sample counts</Badge> : null}
        </div>
        <div className="tbl-wrap">
          <table className="tbl stack tbl-zebra">
            <caption>{desk.isSample ? "Sample counts. Not real data." : "Counts only. No message text is stored."}</caption>
            <thead>
              <tr>
                <th scope="col">Topic</th>
                <th scope="col">Messages this month</th>
                <th scope="col">Forms and Pubs named</th>
                <th scope="col">Possible Pub or guide errors</th>
              </tr>
            </thead>
            <tbody>
              {signals.map((row) => (
                <tr key={row.topicArea}>
                  <th scope="row" data-label="Topic" style={{ fontWeight: 400 }}>
                    {getTopicArea(row.topicArea).name}
                  </th>
                  <td className="num" data-label="Messages this month">
                    {row.messages}
                  </td>
                  <td className="num" data-label="Forms and Pubs named">
                    {row.formsAndPublicationsNamed}
                  </td>
                  <td className="num" data-label="Possible Pub or guide errors">
                    {row.possibleGuideErrors}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card panel stack-gap" aria-labelledby="desk-helpful">
        <h2 id="desk-helpful">How helpful the guides are</h2>
        <div className="tbl-wrap">
          <table className="tbl stack">
            <caption>Answers to &quot;Was this guide helpful?&quot; for each published guide. Only counts are stored.</caption>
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
        <h2 id="desk-upload">Add a desk aid or file</h2>
        <p>The site scans each file for SSNs, ITINs and EINs before it saves the file. Use a PDF or plain text file up to 10 MB.</p>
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
                <option value="Evergreen">{FILE_TAG_LABELS.Evergreen}</option>
                <option value="Prior tax year">{FILE_TAG_LABELS["Prior tax year"]}</option>
                <option value="Coordinator example">{FILE_TAG_LABELS["Coordinator example"]}</option>
              </select>
            </div>
          </div>
          <div className="field">
            <label className="label" htmlFor="upload-note">
              Note (optional)
            </label>
            <input className="input" id="upload-note" name="note" type="text" maxLength={80} aria-describedby="upload-note-hint" disabled={readOnly} />
            <p className="hint" id="upload-note-hint">
              For example, Rev. Nov 2024 or Tax year 2024. Shown next to the file name.
            </p>
          </div>
          <div className="field">
            <label className="label" htmlFor="upload-file">
              Choose the file
            </label>
            <input className="file-input" id="upload-file" name="file" type="file" accept=".pdf,.txt,.csv,.md,application/pdf,text/plain,text/csv,text/markdown" required disabled={readOnly} />
          </div>
          <button className="btn" type="submit" disabled={readOnly}>
            Scan, then save
          </button>
        </form>
        {desk.unpublishedFiles.length > 0 ? (
          <>
            <h3 className="stack-gap">Saved files waiting to be published</h3>
            <ul className="alist">
              {desk.unpublishedFiles.map((file) => (
                <li key={file.id}>
                  <p style={{ margin: "0 0 4px" }}>{file.title}</p>
                  <span className="small muted">
                    {FILE_TAG_LABELS[file.tag]}. {file.piiScanResult}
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
