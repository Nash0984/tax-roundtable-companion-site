import { useEffect, useState } from "react";
import { Link } from "wouter";
import { Badge, Breadcrumbs, SiteShell, Status } from "@/components/content-ui";
import {
  ApiRequestError,
  formatDate,
  plain,
  updateDearBradMode,
  updateSiteSetting,
  useModeratorData,
  type SiteSettingRecord,
} from "@/lib/site-data";

function SiteSettingsEditor({ settings }: { settings: SiteSettingRecord[] }) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    const next: Record<string, string> = {};
    for (const item of settings) {
      next[item.settingKey] = item.valueText;
    }
    setDrafts(next);
  }, [settings]);

  const dearBradEnabled = drafts["dear_brad_mode"] === "true";
  const editableSettings = settings.filter((item) => item.settingKey !== "dear_brad_mode");

  async function toggleDearBrad() {
    setSavingKey("dear_brad_mode");
    setFeedback(null);
    try {
      const result = await updateDearBradMode(!dearBradEnabled);
      setDrafts((curr) => ({ ...curr, dear_brad_mode: result.enabled ? "true" : "false" }));
      setFeedback({
        kind: "ok",
        text: `Navigation and search page label is now "${result.label}".`,
      });
    } catch (err) {
      setFeedback({
        kind: "err",
        text: err instanceof ApiRequestError ? err.message : "Could not update Dear Brad mode.",
      });
    } finally {
      setSavingKey(null);
    }
  }

  async function saveSetting(settingKey: string) {
    const valueText = (drafts[settingKey] ?? "").trim();
    if (!valueText) {
      setFeedback({ kind: "err", text: `${settingKey} cannot be empty.` });
      return;
    }
    setSavingKey(settingKey);
    setFeedback(null);
    try {
      await updateSiteSetting(settingKey, valueText);
      setFeedback({ kind: "ok", text: `Saved ${settingKey} to Neon.` });
    } catch (err) {
      setFeedback({
        kind: "err",
        text: err instanceof ApiRequestError ? err.message : `Could not save ${settingKey}.`,
      });
    } finally {
      setSavingKey(null);
    }
  }

  return (
    <section className="card panel stack-gap" id="admin-site-settings">
      <h2>Site settings (live in Neon)</h2>
      <p className="muted">
        Every label, banner, URL, and display option stored in Neon can be edited here without
        changing code.
      </p>

      {feedback && (
        <div
          className={`alert ${feedback.kind === "ok" ? "alert-ok" : "alert-warn"}`}
          role="status"
          data-testid="status-admin-settings-feedback"
        >
          {feedback.text}
        </div>
      )}

      <div className="head-row stack-gap">
        <div>
          <strong>“Dear Brad” mode</strong>
          <p className="small muted">
            Toggle the navigation tab and page heading between{" "}
            <span className="mono">{drafts["search_tab_label"] || "Search"}</span> and{" "}
            <span className="mono">Dear Brad</span>.
          </p>
        </div>
        <button
          type="button"
          className={dearBradEnabled ? "btn" : "btn btn-outline"}
          data-testid="button-toggle-dear-brad"
          disabled={savingKey === "dear_brad_mode"}
          onClick={() => void toggleDearBrad()}
        >
          {savingKey === "dear_brad_mode"
            ? "Saving..."
            : dearBradEnabled
              ? "Dear Brad: ON (click to switch back)"
              : "Dear Brad: OFF (click to enable)"}
        </button>
      </div>

      <ul className="alist stack-gap">
        {editableSettings.map((item) => (
          <li key={item.settingKey}>
            <label className="label" htmlFor={`setting-${item.settingKey}`}>
              <span className="mono">{item.settingKey}</span>
            </label>
            {item.description && <p className="small muted">{item.description}</p>}
            <div className="search-row">
              <input
                id={`setting-${item.settingKey}`}
                data-testid={`input-setting-${item.settingKey}`}
                className="input"
                type="text"
                maxLength={500}
                value={drafts[item.settingKey] ?? ""}
                onChange={(event) =>
                  setDrafts((curr) => ({ ...curr, [item.settingKey]: event.target.value }))
                }
              />
              <button
                type="button"
                className="btn btn-outline"
                data-testid={`button-save-${item.settingKey}`}
                disabled={savingKey === item.settingKey}
                onClick={() => void saveSetting(item.settingKey)}
              >
                {savingKey === item.settingKey ? "Saving..." : "Save"}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function AdminPage() {
  const { data, isLoading, error, refetch } = useModeratorData();

  if (isLoading) {
    return (
      <SiteShell>
        <div className="wrap page">
          <div className="card" role="status" aria-live="polite">
            <p>Loading Admin from Neon…</p>
          </div>
        </div>
      </SiteShell>
    );
  }

  if (error || !data) {
    return (
      <SiteShell>
        <div className="wrap page">
          <div className="alert alert-warn" role="alert">
            <strong>Could not load Admin.</strong>{" "}
            {error?.message || "Neon database is unavailable."}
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
          <h1>Admin</h1>
          <Badge tone="b-blue">Live Neon</Badge>
        </div>
        {data.siteSettings && data.siteSettings.length > 0 && (
          <SiteSettingsEditor settings={data.siteSettings} />
        )}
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
                {drafts.length} draft {drafts.length === 1 ? "guide" : "guides"} in Neon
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
            Aggregate monthly counts mined read-only from Groups.io topics. No member names, email
            addresses, or raw posts are stored.
          </p>
          {data.topicSignals.length ? (
            <ul className="alist" data-testid="list-admin-topic-signals">
              {data.topicSignals.map((signal) => (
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
            <p className="muted">
              No topic signals mined yet. Run the read-only Groups.io topic miner with a personal
              Groups.io API key to populate monthly topic counts.
            </p>
          )}
        </section>
        <section className="card panel stack-gap" id="desk-guide-suggestions">
          <h2>Guide suggestions from topic signals</h2>
          {data.suggestions.length ? (
            <ul className="alist" data-testid="list-admin-guide-suggestions">
              {data.suggestions.map((suggestion) => (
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
            <p className="muted">
              No open guide suggestions yet. Topics appear here when a monthly count crosses the
              suggestion threshold.
            </p>
          )}
        </section>
        <section className="card panel stack-gap">
          <h2>Sync sources</h2>
          <ul className="plain">
            {data.syncState.map((sync) => (
              <li key={sync.sourceKey}>
                <span className="mono">{sync.sourceKey}</span> ({sync.sourceType}) —{" "}
                {sync.lastStatus}
                {sync.lastSuccessAt
                  ? ` · Last success ${formatDate(sync.lastSuccessAt.slice(0, 10))}`
                  : ""}
                {sync.lastError ? ` · Error: ${sync.lastError}` : ""}
              </li>
            ))}
          </ul>
        </section>
        <p className="stack-gap">
          <Link href="/admin/sign-in/">Admin sign-in information</Link>
        </p>
      </div>
    </SiteShell>
  );
}

export function SignInPage() {
  return (
    <SiteShell>
      <div className="wrap page signin-box">
        <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Admin sign-in" }]} />
        <h1>Admin sign-in</h1>
        <div className="alert alert-info">
          Admin authentication is not configured yet. Visit <Link href="/admin/">Admin</Link> to
          manage live Neon site settings and review records.
        </div>
      </div>
    </SiteShell>
  );
}
