import { useMemo } from "react";
import { Link } from "wouter";
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  RefreshCw,
  UsersRound,
} from "lucide-react";
import {
  Breadcrumbs,
  CollapsibleNotice,
  External,
  safeHttpsHref,
  SiteShell,
} from "@/components/content-ui";
import {
  formatDate,
  useCalendarData,
  type TaxSeasonRecord,
} from "@/lib/site-data";
import { type PartnerEvent } from "@/pages/calendar/calendar-utils";
import { EventCard } from "@/pages/calendar/event-card";

export function CalendarPage() {
  const { data, isLoading, error, refetch } = useCalendarData();
  const events = useMemo(
    () => (data?.partnerEvents ?? []).filter((event: PartnerEvent) => event.status === "approved"),
    [data?.partnerEvents],
  );

  return (
    <SiteShell section="calendar">
      <div className="calendar-intro">
        <div className="wrap">
          <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Calendar" }]} />
          <h1>IRS dates and training events</h1>
          <p className="lead">Key IRS filing dates and partner training sessions. Does not list local site appointments or volunteer shifts.</p>
        </div>
      </div>
      <div className="wrap page calendar-page">
        <div className="calendar-controls">
          <div>
            <h2>IRS tax-season dates</h2>
            <p className="muted">Use these dates for reference. Confirm filing requirements and deadlines with the linked IRS source.</p>
          </div>
          {data?.locatorUrl && safeHttpsHref(data.locatorUrl) && (
            <External href={safeHttpsHref(data.locatorUrl)}>
              Find free tax preparation <ArrowUpRight size={16} aria-hidden="true" />
            </External>
          )}
        </div>
        {isLoading ? (
          <div className="calendar-skeleton" role="status" aria-live="polite" aria-label="Loading calendar">
            <span /><span /><span />
          </div>
        ) : error || !data ? (
          <div className="alert alert-warn" role="alert">
            <strong>Calendar information could not be loaded.</strong> Try again to reload current IRS dates and partner events.
            <button className="btn btn-outline btn-sm calendar-retry" type="button" onClick={() => void refetch()}><RefreshCw size={15} aria-hidden="true" /> Reload calendar</button>
          </div>
        ) : (
          <div className="season-grid">
            {data.taxSeasons.length ? data.taxSeasons.map((season: TaxSeasonRecord) => (
              <article className={`season-card${season.isActive ? " active" : ""}`} key={season.taxYear}>
                <div className="season-topline">
                  <span className="calendar-kicker">Tax year {season.taxYear}</span>
                  {season.isActive && <span className="season-active"><span aria-hidden="true" /> Current reference</span>}
                </div>
                <h3>{season.filingSeasonYear} filing season</h3>
                {season.milestones && season.milestones.length > 0 ? (
                  <ol className="season-milestones">
                    {season.milestones.map((milestone) => {
                      const sourceHref = safeHttpsHref(milestone.sourceUrl);
                      const dateText = milestone.dateDisplay || formatDate(milestone.milestoneDate) || "Date unavailable";
                      return (
                        <li className="season-milestone" key={milestone.id}>
                          <div className="season-milestone-head">
                            <strong className="season-milestone-title">{milestone.title}</strong>
                            <span className="season-milestone-date">{dateText}</span>
                          </div>
                          {milestone.description && (
                            <p className="season-milestone-desc">{milestone.description}</p>
                          )}
                          {sourceHref && (
                            <div className="season-milestone-source">
                              <External href={sourceHref}>{milestone.sourceLabel || "IRS source"}</External>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                ) : (
                  <dl className="season-dates">
                    <div><dt>Season opens</dt><dd>{formatDate(season.seasonOpensOn) || "Not published"}</dd></div>
                    <div><dt>Federal filing deadline</dt><dd>{formatDate(season.filingDeadlineOn) || "Not published"}</dd></div>
                    <div><dt>Annual review</dt><dd>{formatDate(season.annualReviewOn) || "Not published"}</dd></div>
                  </dl>
                )}
                {season.notes && <p className="season-notes">{season.notes}</p>}
              </article>
            )) : <div className="empty-panel"><CalendarDays size={22} aria-hidden="true" /><h3>No IRS dates are published here yet</h3><p>Check the IRS source for current filing-season information.</p></div>}
          </div>
        )}
        <CollapsibleNotice
          tone="info"
          title="About these calendar listings"
          summary="IRS reference dates and approved partner events only"
        >
          <p>
            IRS dates are reference points and can vary by circumstance; confirm deadlines with
            current IRS instructions. Free Tax Prep Navigator is independent and is not operated by the IRS.
            This calendar does not list local site schedules, appointments, or volunteer shifts.{" "}
            {data?.locatorUrl && safeHttpsHref(data.locatorUrl) && (
              <External href={safeHttpsHref(data.locatorUrl)}>IRS Free Tax Prep locator</External>
            )}
          </p>
        </CollapsibleNotice>

        <section className="partner-events-section">
          <div className="calendar-controls">
            <div>
              <p className="eyebrow">From the partner network</p>
              <h2>Approved partner learning events</h2>
              <p className="muted">Training, briefings and learning sessions submitted by partner organizations and reviewed by a moderator.</p>
            </div>
            <Link className="btn" href="/calendar/submit/"><UsersRound size={17} aria-hidden="true" /> Submit an event</Link>
          </div>
          {isLoading ? <div className="event-skeleton" role="status" aria-label="Loading partner events"><span /><span /></div>
            : error ? null
            : events.length ? <div className="calendar-event-list">{events.map((event: PartnerEvent) => <EventCard event={event} key={event.id} />)}</div>
            : <div className="empty-panel empty-events" data-testid="empty-approved-events">
              <div><h3>No approved partner events are listed</h3><p>Check again later for partner learning sessions.</p></div>
            </div>}
        </section>
      </div>
    </SiteShell>
  );
}
