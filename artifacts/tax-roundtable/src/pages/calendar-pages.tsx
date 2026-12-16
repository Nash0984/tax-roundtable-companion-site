import { useMemo, useState, type FormEvent } from "react";
import { Link } from "wouter";
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  Clock3,
  MapPin,
  Monitor,
  RefreshCw,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import {
  Breadcrumbs,
  External,
  safeHttpsHref,
  SiteShell,
} from "@/components/content-ui";
import {
  formatApiError,
  formatDate,
  useCalendarData,
  useMyPartnerEvents,
  usePartnerAccess,
  usePartnerEventQueue,
  reviewPartnerEvent,
  submitPartnerEvent,
  type TaxSeasonRecord,
} from "@/lib/site-data";

type PartnerEvent = {
  id: string;
  title: string;
  organizationName: string;
  organizationDomain: string;
  description: string;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  format: "online" | "in_person" | "hybrid";
  location: string | null;
  eventUrl: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  reviewedAt: string | null;
};

function formatDateTime(iso: string, timeZone: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Date to be confirmed";
  const options: Intl.DateTimeFormatOptions = {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  };
  try {
    return new Intl.DateTimeFormat("en-US", { ...options, timeZone: timeZone || undefined }).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-US", options).format(date);
  }
}

function formatEventDatePart(iso: string, timeZone: string, part: "month" | "day") {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  try {
    return new Intl.DateTimeFormat("en-US", { month: part === "month" ? "short" : undefined, day: part === "day" ? "2-digit" : undefined, timeZone: timeZone || undefined }).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-US", { month: part === "month" ? "short" : undefined, day: part === "day" ? "2-digit" : undefined }).format(date);
  }
}

function localDateTimeToIso(value: string, timeZone: string) {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if (!match) throw new Error("Enter a valid event date and time.");
  const [, year, month, day, hour, minute] = match;
  const wanted = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute));
  let candidate = wanted;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(candidate));
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    const represented = Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day), Number(values.hour), Number(values.minute));
    candidate += wanted - represented;
  }
  return new Date(candidate).toISOString();
}

function formatLabel(format: PartnerEvent["format"]) {
  if (format === "online") return "Online";
  if (format === "in_person") return "In person";
  return "Hybrid";
}

function EventCard({ event }: { event: PartnerEvent }) {
  const eventHref = safeHttpsHref(event.eventUrl);
  return (
    <article className="calendar-event" data-testid={`card-calendar-event-${event.id}`}>
      <div className="calendar-event-date" aria-hidden="true">
        <span>{formatEventDatePart(event.startsAt, event.timeZone, "month")}</span>
        <strong>{formatEventDatePart(event.startsAt, event.timeZone, "day")}</strong>
      </div>
      <div className="calendar-event-body">
        <div className="calendar-event-top">
          <span className="calendar-kicker">{formatLabel(event.format)} · Partner event</span>
          <span className="calendar-event-time"><Clock3 size={15} aria-hidden="true" />{formatDateTime(event.startsAt, event.timeZone)}</span>
        </div>
        <h3>{event.title}</h3>
        <p className="calendar-org">{event.organizationName}</p>
        <p>{event.description}</p>
        <div className="calendar-event-foot">
          {event.location && <span><MapPin size={15} aria-hidden="true" />{event.location}</span>}
          {eventHref && <External href={eventHref}>Event details</External>}
        </div>
      </div>
    </article>
  );
}

export function CalendarPage() {
  const { data, isLoading, error, refetch } = useCalendarData();
  const events = useMemo(
    () => (data?.partnerEvents ?? []).filter((event: PartnerEvent) => event.status === "approved"),
    [data?.partnerEvents],
  );

  return (
    <SiteShell section="calendar">
      <div className="calendar-intro">
        <div className="wrap calendar-intro-grid">
          <div>
            <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Calendar" }]} />
            <p className="eyebrow">Dates worth keeping close</p>
            <h1>Tax season, in one clear view.</h1>
            <p className="lead">Federal filing dates from the IRS, alongside partner learning events that have been reviewed and approved.</p>
          </div>
          <div className="calendar-stamp" aria-label="Calendar scope">
            <CalendarDays size={25} aria-hidden="true" />
            <strong>Federal dates<br />+ approved events</strong>
            <span>No local appointments or volunteer shifts</span>
          </div>
        </div>
      </div>
      <div className="wrap page calendar-page">
        <div className="calendar-controls">
          <div>
            <h2>IRS tax-season dates</h2>
            <p className="muted">Key dates for planning a return. Confirm filing requirements and deadlines with the IRS source.</p>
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
            <strong>Calendar dates are unavailable.</strong> We could not load the current calendar.
            <button className="btn btn-outline btn-sm calendar-retry" type="button" onClick={() => void refetch()}><RefreshCw size={15} aria-hidden="true" /> Try again</button>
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
                <dl className="season-dates">
                  <div><dt>Season opens</dt><dd>{formatDate(season.seasonOpensOn) || "Not published"}</dd></div>
                  <div><dt>Federal filing deadline</dt><dd>{formatDate(season.filingDeadlineOn) || "Not published"}</dd></div>
                  <div><dt>Annual review</dt><dd>{formatDate(season.annualReviewOn) || "Not published"}</dd></div>
                </dl>
                {season.notes && <p className="season-notes">{season.notes}</p>}
              </article>
            )) : <div className="empty-panel"><CalendarDays size={22} aria-hidden="true" /><h3>No IRS dates are published here yet</h3><p>Check the IRS source for current filing-season information.</p></div>}
          </div>
        )}
        <div className="calendar-source-note">
          <ShieldCheck size={19} aria-hidden="true" />
          <p>IRS dates are reference points, not a substitute for current IRS instructions. Dates can vary by circumstance.</p>
          {data?.locatorUrl && safeHttpsHref(data.locatorUrl) && <External href={safeHttpsHref(data.locatorUrl)}>IRS Free Tax Prep locator</External>}
        </div>

        <section className="partner-events-section">
          <div className="calendar-controls">
            <div>
              <p className="eyebrow">From the partner network</p>
              <h2>Approved partner events</h2>
              <p className="muted">Training, briefings, and learning sessions shared by nonprofit partners.</p>
            </div>
            <Link className="btn" href="/calendar/submit/"><UsersRound size={17} aria-hidden="true" /> Submit an event</Link>
          </div>
          {isLoading ? <div className="event-skeleton" role="status" aria-label="Loading partner events"><span /><span /></div>
            : error ? null
            : events.length ? <div className="calendar-event-list">{events.map((event: PartnerEvent) => <EventCard event={event} key={event.id} />)}</div>
            : <div className="empty-panel empty-events" data-testid="empty-approved-events">
              <div className="empty-calendar-icon"><CalendarDays size={23} aria-hidden="true" /></div>
              <div><h3>No partner events are listed right now</h3><p>When a partner event is reviewed and approved, it will appear here. This calendar does not list local tax-site schedules, appointments, or volunteer shifts.</p></div>
            </div>}
        </section>
        <p className="calendar-boundary">This is a reference calendar for IRS tax-season dates and approved partner events only.</p>
      </div>
    </SiteShell>
  );
}

const EMPTY_FORM = {
  title: "",
  organizationName: "",
  description: "",
  startsAt: "",
  endsAt: "",
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York",
  format: "online" as "online" | "in_person" | "hybrid",
  location: "",
  eventUrl: "",
};

export function CalendarSubmitPage() {
  const access = usePartnerAccess();
  const mine = useMyPartnerEvents();
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const verified = Boolean(access.data?.verifiedMember);
  const role = access.data?.role;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!verified || busy) return;
    if (new Date(form.endsAt) <= new Date(form.startsAt)) {
      setStatus({ kind: "error", text: "The end time must be later than the start time." });
      return;
    }
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: form.timeZone }).format();
    } catch {
      setStatus({ kind: "error", text: "Enter a valid IANA time zone, such as America/Chicago." });
      return;
    }
    const url = safeHttpsHref(form.eventUrl);
    if (!url) {
      setStatus({ kind: "error", text: "Enter a valid HTTPS event details link." });
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      await submitPartnerEvent({
        ...form,
        startsAt: localDateTimeToIso(form.startsAt, form.timeZone),
        endsAt: localDateTimeToIso(form.endsAt, form.timeZone),
        location: form.location.trim(),
        eventUrl: url,
      });
      setForm(EMPTY_FORM);
      setStatus({ kind: "success", text: "Your event was submitted for review. It will not appear publicly unless a moderator approves it." });
      await mine.refetch();
    } catch (err) {
      setStatus({ kind: "error", text: err instanceof RangeError || (err instanceof Error && err.message.startsWith("Enter a valid")) ? (err as Error).message : formatApiError(err, "moderator").message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <SiteShell section="calendar">
      <div className="wrap page calendar-submit-page">
        <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Calendar", href: "/calendar/" }, { label: "Submit an event" }]} />
        <div className="submission-heading">
          <div><p className="eyebrow">Partner calendar</p><h1>Share a learning event.</h1><p className="lead">Submissions are reviewed before they appear on the public calendar. Only partner events are accepted—not tax-site schedules, shifts, or appointments.</p></div>
          <div className="submission-mark"><UsersRound size={23} aria-hidden="true" /><span>For verified<br />partner members</span></div>
        </div>
        {access.isLoading ? (
          <div className="form-skeleton" role="status" aria-label="Checking partner membership"><span /><span /><span /></div>
        ) : access.error ? (
          <div className="alert alert-warn" role="alert"><strong>Membership could not be checked.</strong> Try again before submitting. <button className="linkbtn" type="button" onClick={() => void access.refetch()}>Retry check</button></div>
        ) : !verified ? (
          <section className="access-panel" aria-labelledby="access-title">
            <div className="access-icon"><ShieldCheck size={24} aria-hidden="true" /></div>
            <div><p className="eyebrow">Member verification required</p><h2 id="access-title">Sign in with your partner account</h2><p>{access.data?.message || "Event submissions are available to verified members of participating partner groups."}</p><p>After signing in, your Groups.io membership must be verified before the submission form is available.</p><Link className="btn" href="/sign-in/">Continue to sign in</Link></div>
          </section>
        ) : (
          <div className="submission-layout">
            <form className="event-form" onSubmit={(event) => void submit(event)}>
              <div className="form-intro"><span className="form-step">01</span><div><h2>Event details</h2><p>Keep the listing clear enough for a volunteer to decide if it is relevant.</p></div></div>
              <div className="field"><label className="label" htmlFor="event-title">Event title</label><input className="input" id="event-title" required maxLength={140} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
              <div className="field"><label className="label" htmlFor="event-org">Partner organization</label><input className="input" id="event-org" required maxLength={120} value={form.organizationName} onChange={(e) => setForm({ ...form, organizationName: e.target.value })} /><p className="hint">Your verified organization domain will be attached to the submission.</p></div>
              <div className="field"><label className="label" htmlFor="event-description">What will participants learn?</label><textarea className="input" id="event-description" required maxLength={1200} rows={4} aria-describedby="event-description-hint" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /><p className="hint" id="event-description-hint">This text becomes public if approved. Do not include taxpayer details or private attendee information.</p></div>
              <fieldset className="field format-field"><legend className="label">Event format</legend><div className="format-options">
                {(["online", "in_person", "hybrid"] as const).map((item) => <label key={item} className={`format-choice${form.format === item ? " selected" : ""}`}><input type="radio" name="format" value={item} checked={form.format === item} onChange={() => setForm({ ...form, format: item })} /><span>{item === "online" ? <Monitor size={17} aria-hidden="true" /> : item === "in_person" ? <MapPin size={17} aria-hidden="true" /> : <UsersRound size={17} aria-hidden="true" />}{formatLabel(item)}</span></label>)}
              </div></fieldset>
              {form.format !== "online" && <div className="field"><label className="label" htmlFor="event-location">Location</label><input className="input" id="event-location" required maxLength={180} value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="City, state, or venue" /></div>}
              <div className="field"><label className="label" htmlFor="event-start">Starts</label><input className="input" id="event-start" type="datetime-local" required value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} /></div>
              <div className="field"><label className="label" htmlFor="event-end">Ends</label><input className="input" id="event-end" type="datetime-local" required value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} /></div>
              <div className="field"><label className="label" htmlFor="event-timezone">Time zone</label><input className="input" id="event-timezone" required maxLength={64} value={form.timeZone} onChange={(e) => setForm({ ...form, timeZone: e.target.value })} /><p className="hint">Use an IANA time zone, such as America/Chicago.</p></div>
              <div className="field"><label className="label" htmlFor="event-url">Event information URL</label><input className="input" id="event-url" type="url" required inputMode="url" placeholder="https://" value={form.eventUrl} onChange={(e) => setForm({ ...form, eventUrl: e.target.value })} /></div>
              {status && <div className={`alert ${status.kind === "success" ? "alert-ok" : "alert-warn"}`} role={status.kind === "error" ? "alert" : "status"}>{status.kind === "success" && <Check size={17} aria-hidden="true" />} {status.text}</div>}
              <div className="form-submit-row"><p>By submitting, you confirm these details are accurate and suitable for a public listing.</p><button className="btn" type="submit" disabled={busy}>{busy ? "Submitting…" : "Send for review"}</button></div>
            </form>
            <aside className="submission-aside">
              <div className="review-note"><ShieldCheck size={20} aria-hidden="true" /><h3>Review before publishing</h3><p>A moderator checks every submission. Pending and rejected listings are never shown on the public calendar.</p></div>
              <div className="my-events"><div className="head-row"><h2>Your submissions</h2><span className="small muted">{role ? `Access: ${role}` : ""}</span></div>
                {mine.isLoading ? <p className="muted">Loading your submissions…</p> : mine.error ? <div className="inline-error" role="alert">Your submission history could not load. <button className="linkbtn" type="button" onClick={() => void mine.refetch()}>Retry</button></div> : mine.data?.length ? <ul className="submission-list">{mine.data.map((item: PartnerEvent) => <li key={item.id}><strong>{item.title}</strong><span className={`submission-status status-${item.status}`}>{item.status}</span><span className="small muted">{formatDate(item.createdAt)}</span>{item.status === "rejected" && <p className="small muted">This listing was not approved. Review the submission details before submitting an updated event.</p>}</li>)}</ul> : <div className="mini-empty">You have not submitted an event yet.</div>}
              </div>
            </aside>
          </div>
        )}
      </div>
    </SiteShell>
  );
}

export function AdminEventsPage() {
  const access = usePartnerAccess();
  const queue = usePartnerEventQueue();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const canReview = Boolean(access.data?.verifiedMember && ["moderator", "admin"].includes(access.data?.role || ""));

  async function decide(event: PartnerEvent, decision: "approve" | "reject") {
    const reason = decision === "reject" ? window.prompt("Give a short reason for the submitter. This is not shown publicly.") : "";
    if (decision === "reject" && reason === null) return;
    setBusyId(event.id);
    setNotice("");
    try {
      await reviewPartnerEvent(event.id, { decision, reason: reason || "" });
      setNotice(`“${event.title}” was ${decision === "approve" ? "approved" : "rejected"}.`);
      await queue.refetch();
    } catch (err) {
      setNotice(formatApiError(err, "moderator").message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <SiteShell>
      <div className="wrap page event-admin-page">
        <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Moderator desk", href: "/admin/" }, { label: "Partner event review" }]} />
        <div className="head-row admin-events-heading"><div><p className="eyebrow">Moderator workspace</p><h1>Partner event review</h1></div><Link href="/calendar/">View public calendar</Link></div>
        <p className="lead">Check relevance and completeness before a partner event is published. Only approved partner events appear publicly.</p>
        {access.isLoading ? <div className="form-skeleton" role="status" aria-label="Checking moderator access"><span /><span /></div>
          : access.error ? <div className="alert alert-warn" role="alert"><strong>Moderator access could not be checked.</strong> <button className="linkbtn" type="button" onClick={() => void access.refetch()}>Retry</button></div>
          : !canReview ? <section className="access-panel unauthorized-panel"><div className="access-icon"><ShieldCheck size={24} aria-hidden="true" /></div><div><p className="eyebrow">Restricted queue</p><h2>Moderator access required</h2><p>{access.data?.message || "This review queue is available only to verified partner moderators and administrators."}</p><Link href="/admin/sign-in/" className="btn btn-outline">Moderator sign-in information</Link></div></section>
          : queue.isLoading ? <div className="event-skeleton" role="status" aria-label="Loading pending event submissions"><span /><span /></div>
          : queue.error ? <div className="alert alert-warn" role="alert"><strong>Submissions could not be loaded.</strong> <button className="linkbtn" type="button" onClick={() => void queue.refetch()}>Retry</button></div>
          : <>
            {notice && <div className="alert alert-info" role="status" aria-live="polite">{notice}</div>}
            <div className="queue-count"><span className="queue-count-num">{(queue.data ?? []).filter((item: PartnerEvent) => item.status === "pending").length}</span><span>awaiting review</span></div>
            {(queue.data ?? []).filter((item: PartnerEvent) => item.status === "pending").length ? <div className="review-queue">
              {(queue.data ?? []).filter((item: PartnerEvent) => item.status === "pending").map((event: PartnerEvent) => <article className="review-card" key={event.id}>
                <div className="review-card-top"><span className="submission-status status-pending">Pending review</span><span className="small muted">Submitted {formatDate(event.createdAt)}</span></div>
                <h2>{event.title}</h2><p className="calendar-org">{event.organizationName} · {event.organizationDomain}</p><p>{event.description}</p>
                <dl className="review-facts"><div><dt>When</dt><dd>{formatDateTime(event.startsAt, event.timeZone)} – {formatDateTime(event.endsAt, event.timeZone)}</dd></div><div><dt>Format</dt><dd>{formatLabel(event.format)}{event.location ? ` · ${event.location}` : ""}</dd></div><div><dt>Public details</dt><dd>{safeHttpsHref(event.eventUrl) ? <External href={safeHttpsHref(event.eventUrl)}>{event.eventUrl}</External> : "No valid HTTPS event link"}</dd></div></dl>
                <div className="review-actions"><button className="btn" type="button" disabled={busyId === event.id} onClick={() => void decide(event, "approve")}><Check size={17} aria-hidden="true" /> Approve event</button><button className="btn btn-danger-outline" type="button" disabled={busyId === event.id} onClick={() => void decide(event, "reject")}>{busyId === event.id ? "Saving…" : "Reject"}</button></div>
              </article>)}
            </div> : <div className="empty-panel"><Check size={23} aria-hidden="true" /><h2>The review queue is clear</h2><p>New partner submissions will appear here when they are ready for moderation.</p></div>}
          </>}
      </div>
    </SiteShell>
  );
}
