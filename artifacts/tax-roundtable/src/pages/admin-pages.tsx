import { Link } from "wouter";
import { Badge, Breadcrumbs, SiteShell, Status } from "@/components/content-ui";
import { formatApiError, formatDate, plain, useModeratorData } from "@/lib/site-data";

export function AdminPage() {
  const { data, isLoading, error, refetch } = useModeratorData();

  if (isLoading) {
    return (
      <SiteShell>
        <div className="wrap page">
          <div className="card" role="status" aria-live="polite">
            <p>Loading the current moderator reference view…</p>
          </div>
        </div>
      </SiteShell>
    );
  }

  if (error || !data) {
    const apiError = formatApiError(error, "moderator");
    return (
      <SiteShell>
        <div className="wrap page">
          <div
            className="alert alert-warn"
            role="alert"
            data-error-code={apiError.code}
          >
            <strong>{apiError.title}.</strong> {apiError.message}
          </div>
          <p className="stack-gap">
            <button type="button" className="btn btn-outline" onClick={() => void refetch()}>
              Retry
            </button>
          </p>
        </div>
      </SiteShell>
    );
  }

  const drafts = data.drafts;
  const reportedCount = data.corrections.filter((item) => item.status === "Reported").length;
  const sourceCheckedCount = data.corrections.filter(
    (item) => item.status === "Source checked",
  ).length;

  return (
    <SiteShell>
      <div className="wrap page">
        <div className="head-row">
          <h1>Moderator desk</h1>
          <Badge tone="b-blue">Current reference view · Read-only</Badge>
        </div>
        <div className="alert alert-info" data-testid="status-admin-sample-data">
          This reference desk is read-only. Verified partner moderators can approve or reject event
          submissions in the separate event-review queue.
        </div>
        <Link className="admin-events-cta" href="/admin/events/">
          <span><strong>Partner event submissions</strong><small>Open the approval queue for partner calendar events.</small></span>
          <span aria-hidden="true">Review queue →</span>
        </Link>
        <section className="card panel stack-gap">
          <h2>Queue summary</h2>
          <ul className="plain">
            <li>
              <a href="#desk-corrections">
                {reportedCount} reported and {sourceCheckedCount} source-checked Pub corrections
              </a>
            </li>
            <li>
              <a href="#desk-drafts">
                {drafts.length} draft {drafts.length === 1 ? "guide" : "guides"} in the reference library
              </a>
            </li>
            <li>
              {data.guidesNeedingReview.length} published{" "}
              {data.guidesNeedingReview.length === 1 ? "guide" : "guides"} due for review
            </li>
          </ul>
        </section>
        <div className="grid grid-2">
          <section className="card panel" id="desk-corrections">
            <h2>Check Pub corrections</h2>
            <p className="muted">
              Includes member-submitted reports waiting for source review. Status changes will be
              enabled once moderator sign-in is configured.
            </p>
            <ul className="alist">
              {data.corrections.map((item) => (
                <li key={item.id}>
                  <p>
                    <span className="mono">{item.publication}</span> {item.page}:{" "}
                    {plain(item.whatIsWrong)}
                  </p>
                  <Status status={item.status} />
                  <p className="small muted">
                    {item.showOnSite ? "Shown on public site" : "Hidden until verified"} · Reported
                    by {item.reportedBy || "Moderator"}
                    {item.reportedOn ? ` on ${formatDate(item.reportedOn)}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          </section>
          <section className="card panel" id="desk-drafts">
            <h2>Draft guides</h2>
            {drafts.length ? (
              <ul className="alist">
                {drafts.map((guide) => {
                  const hasBody = Boolean(
                    guide.summary ||
                      guide.shortAnswer ||
                      guide.sources.length ||
                      guide.sections.length,
                  );
                  return (
                    <li key={guide.slug}>
                      <strong>{guide.title}</strong>
                      <p className="small muted">
                        Tax year {guide.taxYear} returns ·{" "}
                        {hasBody ? "Draft with body content" : "Outline / stub draft"}
                      </p>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p>No draft guides are currently stored.</p>
            )}
          </section>
        </div>
        <section className="card panel stack-gap">
          <h2>Guide review dates</h2>
          {data.publishedGuides.map((guide) => (
            <p key={guide.slug}>
              <Link href={`/guides/${guide.slug}/`}>{guide.title}</Link> ·{" "}
              {guide.reviewDue
                ? "Review due"
                : guide.nextReviewOn
                  ? `Next review ${formatDate(guide.nextReviewOn)}`
                  : "No review date set"}
            </p>
          ))}
        </section>
        <section className="card panel stack-gap">
          <h2>Reader feedback</h2>
          <div data-testid="status-admin-reader-feedback">
            {data.publishedGuides.map((guide) => (
              <p key={guide.slug}>
                <strong>{guide.title}</strong>: {guide.helpful.yes} yes / {guide.helpful.no} no
              </p>
            ))}
          </div>
        </section>
        <section className="card panel stack-gap" id="desk-topic-signals">
          <h2>Groups.io topic signals</h2>
          <p className="muted">
            Monthly topic counts are calculated from Groups.io subject lines and short summaries.
            The app stores aggregate counts, not member names, email addresses, or raw post text.
            Showing the 20 most recent monthly groups ({data.topicSignals.length} total).
          </p>
          {data.topicSignals.length ? (
            <ul className="alist" data-testid="list-admin-topic-signals">
              {data.topicSignals.slice(0, 20).map((signal) => (
                <li key={`${signal.month}-${signal.topicArea}-${signal.subgroupName}`}>
                  <p>
                    <strong>{signal.month}</strong> · <span className="mono">{signal.topicArea}</span>{" "}
                    ({signal.subgroupName}) — {signal.messages} messages
                  </p>
                  <p className="small muted">
                    {signal.formsAndPublicationsNamed} IRS form/pub references ·{" "}
                    {signal.possibleGuideErrors} possible pub error flags
                    {signal.topSubTags?.length ? ` · Tags: ${signal.topSubTags.join(", ")}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No topic signals mined yet.</p>
          )}
        </section>
        <section className="card panel stack-gap" id="desk-guide-suggestions">
          <h2>Possible guide needs</h2>
          <p className="muted">
            Themes that crossed the monthly discussion threshold ({data.suggestions.length} total;
            showing the latest 15). These are suggestions for review, not approved guides.
          </p>
          {data.suggestions.length ? (
            <ul className="alist" data-testid="list-admin-guide-suggestions">
              {data.suggestions.slice(0, 15).map((suggestion) => (
                <li key={suggestion.id}>
                  <p>
                    <strong>{suggestion.month}</strong> ·{" "}
                    <span className="mono">{suggestion.topicArea}</span> ({suggestion.messageCount}{" "}
                    messages) · <Badge tone="b-blue">{suggestion.status}</Badge>
                  </p>
                  <p className="small muted">
                    {suggestion.namedReferences.length
                      ? `References: ${suggestion.namedReferences.join(", ")}`
                      : "No specific IRS references extracted"}
                    {suggestion.topSubTags.length
                      ? ` · Tags: ${suggestion.topSubTags.join(", ")}`
                      : ""}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No open guide suggestions yet.</p>
          )}
        </section>
        <section className="card panel stack-gap">
          <h2>Reference update sources</h2>
          <ul className="plain">
            {data.syncState.map((sync) => (
              <li key={sync.sourceKey}>
                <span className="mono">{sync.sourceKey}</span> ({sync.sourceType}) —{" "}
                {sync.lastStatus}
              </li>
            ))}
          </ul>
        </section>
        <p className="stack-gap">
          <Link href="/admin/sign-in/">Moderator sign-in information</Link>
        </p>
      </div>
    </SiteShell>
  );
}

export function SignInPage() {
  return (
    <SiteShell>
      <div className="wrap page signin-box">
        <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Moderator sign-in" }]} />
        <div className="signin-intro">
          <p className="eyebrow">For trusted editors</p>
          <h1>Moderator sign-in</h1>
          <p className="lead">
            Sign in with the email address subscribed to the Free Tax Prep Roundtable Groups.io
            group. The system checks your group membership and moderator role before allowing event
            review.
          </p>
        </div>
        <section className="signin-info-card">
          <div className="signin-info-mark" aria-hidden="true">FT</div>
          <div>
            <h2>Verify your Groups.io moderator role</h2>
            <p>
              Once signed in, verified Groups.io moderators and owners can approve or reject partner
              event submissions. The read-only reference desk remains available below.
            </p>
            <div className="btn-row">
              <Link className="btn" href="/sign-in">Continue to sign in</Link>
              <Link className="btn btn-outline" href="/admin/events/">Open event review queue</Link>
              <Link className="btn btn-outline" href="/admin/">Open the read-only desk</Link>
            </div>
          </div>
        </section>
      </div>
    </SiteShell>
  );
}
