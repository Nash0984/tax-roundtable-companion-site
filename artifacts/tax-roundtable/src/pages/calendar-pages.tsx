import { useMemo, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { useAuth } from "@/lib/auth";
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  Clock3,
  LogOut,
  MapPin,
  Monitor,
  RefreshCw,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { basePath } from "@/App";
import {
  Breadcrumbs,
  CollapsibleNotice,
  External,
  safeHttpsHref,
  SiteShell,
} from "@/components/content-ui";
import {
  addEventToGoogleCalendar,
  WorkspaceConfirmDialog,
} from "@/components/workspace-export";
import {
  formatApiError,
  formatDate,
  useCalendarData,
  useMyPartnerEvents,
  usePartnerAccess,
  usePartnerEventQueue,
  reviewPartnerEvent,
  submitPartnerEvent,
  useSiteData,
  type PartnerCalendarEvent,
  type TaxSeasonRecord,
} from "@/lib/site-data";

type PartnerEvent = PartnerCalendarEvent;

function formatDateTime(iso: string, timeZone: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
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
  const [, rawYear, rawMonth, rawDay, rawHour, rawMinute] = match;
  const year = Number(rawYear);
  const month = Number(rawMonth);
  const day = Number(rawDay);
  const hour = Number(rawHour);
  const minute = Number(rawMinute);

  const checkDate = new Date(Date.UTC(year, month - 1, day, hour, minute));
  if (
    checkDate.getUTCFullYear() !== year ||
    checkDate.getUTCMonth() !== month - 1 ||
    checkDate.getUTCDate() !== day ||
    checkDate.getUTCHours() !== hour ||
    checkDate.getUTCMinutes() !== minute
  ) {
    throw new Error("Enter a real calendar date and time.");
  }

  const wanted = checkDate.getTime();
  let candidate = wanted;
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = formatter.formatToParts(new Date(candidate));
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    const represented = Date.UTC(
      Number(values.year),
      Number(values.month) - 1,
      Number(values.day),
      Number(values.hour),
      Number(values.minute),
    );
    candidate += wanted - represented;
  }

  const finalParts = formatter.formatToParts(new Date(candidate));
  const finalValues = Object.fromEntries(finalParts.map((part) => [part.type, part.value]));
  if (
    Number(finalValues.year) !== year ||
    Number(finalValues.month) !== month ||
    Number(finalValues.day) !== day ||
    Number(finalValues.hour) !== hour ||
    Number(finalValues.minute) !== minute
  ) {
    throw new Error(
      `That local time does not exist in ${timeZone} (for example, during a daylight saving transition).`,
    );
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
  const [confirmOpen, setConfirmOpen] = useState(false);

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
        {event.intendedRoles.length > 0 && (
          <p className="calendar-event-audience">
            <strong>Intended for:</strong> {event.intendedRoles.join(", ")}
          </p>
        )}
        <div className="calendar-event-foot">
          {event.location && <span><MapPin size={15} aria-hidden="true" />{event.location}</span>}
          {eventHref && <External href={eventHref}>Event details</External>}
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setConfirmOpen(true)}
          >
            <CalendarDays size={15} aria-hidden="true" />
            <span>Add to Google Calendar</span>
          </button>
        </div>
      </div>
      <WorkspaceConfirmDialog
        open={confirmOpen}
        title="Add event to Google Calendar"
        actionLabel="Create calendar event in your primary Google Calendar"
        targetName={event.title}
        itemCountLabel="1 calendar event"
        onConfirm={async () => {
          const created = await addEventToGoogleCalendar({
            summary: event.title,
            description: [event.organizationName, event.description, eventHref || ""]
              .filter(Boolean)
              .join("\n\n"),
            location: event.location || undefined,
            startsAt: event.startsAt,
            endsAt: event.endsAt,
            timeZone: event.timeZone,
          });
          return {
            url: created.htmlLink,
            linkLabel: "Open in Google Calendar",
            message: "Added event to your primary Google Calendar.",
          };
        }}
        onClose={() => setConfirmOpen(false)}
      />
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
        <div className="wrap">
          <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Calendar" }]} />
          <h1>IRS dates and partner events</h1>
          <p className="lead">Reference dates from IRS sources and learning events approved by partner moderators. This is not a calendar for local appointments or volunteer shifts.</p>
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
          role="note"
        >
          <p>
            IRS dates are reference points and can vary by circumstance; confirm deadlines with
            current IRS instructions. The Roundtable is independent and is not operated by the IRS.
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
  intendedRoleIds: [] as string[],
};

export function CalendarSubmitPage() {
  const { isSignedIn, signOut } = useAuth();
  const { data: siteData } = useSiteData();
  const access = usePartnerAccess();
  const verified = Boolean(access.data?.verifiedMember);
  const role = access.data?.role;
  const mine = useMyPartnerEvents(verified);
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!verified || busy) return;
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
    let startsAtIso: string;
    let endsAtIso: string;
    try {
      startsAtIso = localDateTimeToIso(form.startsAt, form.timeZone);
      endsAtIso = localDateTimeToIso(form.endsAt, form.timeZone);
    } catch (err) {
      setStatus({
        kind: "error",
        text: err instanceof Error ? err.message : "Enter a valid event date and time.",
      });
      return;
    }
    if (new Date(endsAtIso) <= new Date(startsAtIso)) {
      setStatus({ kind: "error", text: "The end time must be later than the start time." });
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      await submitPartnerEvent({
        ...form,
        startsAt: startsAtIso,
        endsAt: endsAtIso,
        location: form.location.trim(),
        eventUrl: url,
      });
      setForm(EMPTY_FORM);
      setStatus({
        kind: "success",
        text: "Your event was submitted for review. It will not appear publicly unless a moderator approves it.",
      });
      await mine.refetch();
    } catch (err) {
      setStatus({ kind: "error", text: formatApiError(err, "moderator").message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <SiteShell section="calendar">
      <div className="wrap page calendar-submit-page">
        <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Calendar", href: "/calendar/" }, { label: "Submit an event" }]} />
        <div className="submission-heading">
          <div><p className="eyebrow">Partner calendar</p><h1>Submit a partner learning event</h1><p className="lead">Moderators review partner training and briefings before publication. Do not submit local site shifts or appointments.</p></div>
        </div>
        {access.isLoading ? (
          <div className="form-skeleton" role="status" aria-label="Checking partner membership"><span /><span /><span /></div>
        ) : access.error ? (
          <div className="alert alert-warn" role="alert"><strong>Membership could not be checked.</strong> Try again before submitting. <button className="linkbtn" type="button" onClick={() => void access.refetch()}>Retry check</button></div>
        ) : !verified ? (
          <section className="access-panel" aria-labelledby="access-title">
            <div>
              <p className="eyebrow">Member verification required</p>
              <h2 id="access-title">Verify your partner account</h2>
              <p>{access.data?.message || "Sign in so we can verify your Groups.io partner membership before opening the form."}</p>
              <div className="btn-row">
                {!isSignedIn ? (
                  <Link className="btn" href="/sign-in">Continue to sign in</Link>
                ) : (
                  <button
                    className="btn btn-outline"
                    type="button"
                    onClick={() => void signOut(`${basePath}/sign-in`)}
                  >
                    <LogOut size={16} aria-hidden="true" /> Switch account
                  </button>
                )}
              </div>
            </div>
          </section>
        ) : (
          <div className="submission-layout">
            <form className="event-form" onSubmit={(event) => void submit(event)}>
              <div className="form-intro"><span className="form-step" aria-hidden="true">01</span><div><h2>Event details</h2><p>Give volunteers enough information to decide whether the session is relevant.</p></div></div>
              <div className="field"><label className="label" htmlFor="event-title">Event title</label><input className="input" id="event-title" required maxLength={140} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
              <div className="field"><label className="label" htmlFor="event-org">Partner organization</label><input className="input" id="event-org" required maxLength={120} value={form.organizationName} onChange={(e) => setForm({ ...form, organizationName: e.target.value })} /><p className="hint">Verified domain: <span className="mono">{access.data?.organizationDomain}</span></p></div>
              <div className="field"><label className="label" htmlFor="event-description">What will participants learn?</label><textarea className="input" id="event-description" required maxLength={1200} rows={4} aria-describedby="event-description-hint" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /><p className="hint" id="event-description-hint">This text becomes public if approved. Do not include taxpayer or client details, or private attendee information. Automatic checks flag common taxpayer ID, email, and phone patterns; they do not reliably recognize names or addresses.</p></div>
              <fieldset className="field role-audience-field" aria-describedby="event-roles-hint">
                <legend className="label">Who is this event for? (optional)</legend>
                <p className="hint" id="event-roles-hint">Choose every volunteer role the partner says the event serves. These labels appear with approved events.</p>
                {siteData?.trainingRoles.length ? (
                  <div className="role-audience-options">
                    {siteData.trainingRoles.map((trainingRole) => (
                      <label className="role-audience-option" key={trainingRole.id}>
                        <input
                          type="checkbox"
                          name="intendedRoleIds"
                          value={trainingRole.id}
                          checked={form.intendedRoleIds.includes(trainingRole.id)}
                          onChange={(event) =>
                            setForm({
                              ...form,
                              intendedRoleIds: event.target.checked
                                ? [...form.intendedRoleIds, trainingRole.id]
                                : form.intendedRoleIds.filter((id) => id !== trainingRole.id),
                            })
                          }
                        />
                        <span>{trainingRole.title}</span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <p className="hint">Role labels are temporarily unavailable. You can submit the event without them.</p>
                )}
              </fieldset>
              <fieldset className="field format-field"><legend className="label">Event format</legend><div className="format-options">
                {(["online", "in_person", "hybrid"] as const).map((item) => <label key={item} className={`format-choice${form.format === item ? " selected" : ""}`}><input type="radio" name="format" value={item} checked={form.format === item} onChange={() => setForm({ ...form, format: item })} /><span>{item === "online" ? <Monitor size={17} aria-hidden="true" /> : item === "in_person" ? <MapPin size={17} aria-hidden="true" /> : <UsersRound size={17} aria-hidden="true" />}{formatLabel(item)}</span></label>)}
              </div></fieldset>
              {form.format !== "online" && <div className="field"><label className="label" htmlFor="event-location">Location</label><input className="input" id="event-location" required maxLength={180} value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="City, state, or venue" /></div>}
              <div className="field"><label className="label" htmlFor="event-start">Starts</label><input className="input" id="event-start" type="datetime-local" required value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} /></div>
              <div className="field"><label className="label" htmlFor="event-end">Ends</label><input className="input" id="event-end" type="datetime-local" required value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} /></div>
              <div className="field"><label className="label" htmlFor="event-timezone">Time zone</label><input className="input" id="event-timezone" required maxLength={64} value={form.timeZone} onChange={(e) => setForm({ ...form, timeZone: e.target.value })} /><p className="hint">Use an IANA time zone, such as America/Chicago.</p></div>
              <div className="field"><label className="label" htmlFor="event-url">Event information link</label><input className="input" id="event-url" type="url" required inputMode="url" placeholder="https://" value={form.eventUrl} onChange={(e) => setForm({ ...form, eventUrl: e.target.value })} /><p className="hint">Use an HTTPS link with details about registration or the session.</p></div>
              {status && <div className={`alert ${status.kind === "success" ? "alert-ok" : "alert-warn"}`} role={status.kind === "error" ? "alert" : "status"}>{status.kind === "success" && <Check size={17} aria-hidden="true" />} {status.text}</div>}
              <div className="form-submit-row"><p>By submitting, you confirm these details are accurate and suitable for a public listing.</p><button className="btn" type="submit" disabled={busy}>{busy ? "Submitting…" : "Send for review"}</button></div>
            </form>
            <aside className="submission-aside">
              <div className="review-note">
                <ShieldCheck size={20} aria-hidden="true" />
                <h3>Moderator review comes first</h3>
                <p>Every submission is reviewed. Pending and rejected listings do not appear on the public calendar.</p>
                <button
                  className="linkbtn small"
                  type="button"
                  onClick={() => void signOut(basePath || "/")}
                >
                  Sign out
                </button>
              </div>
              <div className="my-events"><div className="head-row"><h2>Your submissions</h2><span className="small muted">{role ? `Access: ${role}` : ""}</span></div>
                {mine.isLoading ? <p className="muted" role="status">Loading your event submissions…</p> : mine.error ? <div className="inline-error" role="alert">Your submission history could not be loaded. <button className="linkbtn" type="button" onClick={() => void mine.refetch()}>Try again</button></div> : mine.data?.length ? <ul className="submission-list">{mine.data.map((item: PartnerEvent) => <li key={item.id}><strong>{item.title}</strong><span className={`submission-status status-${item.status}`}>{item.status === "approved" ? "Approved" : item.status === "rejected" ? "Not approved" : "Pending review"}</span><span className="small muted">Submitted {formatDate(item.createdAt)}</span>{item.intendedRoles.length > 0 && <span className="small muted">For: {item.intendedRoles.join(", ")}</span>}{item.status === "rejected" && <p className="small muted">{item.reviewReason ? `Moderator note: ${item.reviewReason}` : "This event was not approved. Review the details before submitting an updated event."}</p>}</li>)}</ul> : <div className="mini-empty">You have not submitted an event yet.</div>}
              </div>
            </aside>
          </div>
        )}
      </div>
    </SiteShell>
  );
}

export function AdminEventsPage() {
  const { isSignedIn, signOut } = useAuth();
  const access = usePartnerAccess();
  const canReview = Boolean(
    access.data?.verifiedMember && ["moderator", "admin"].includes(access.data?.role || ""),
  );
  const queue = usePartnerEventQueue(canReview);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectError, setRejectError] = useState("");
  const [notice, setNotice] = useState("");

  async function approve(event: PartnerEvent) {
    setBusyId(event.id);
    setNotice("");
    try {
      await reviewPartnerEvent(event.id, { decision: "approve", reason: "" });
      setNotice(`“${event.title}” was approved and is now live on the public calendar.`);
      if (rejectingId === event.id) {
        setRejectingId(null);
        setRejectReason("");
        setRejectError("");
      }
      await queue.refetch();
    } catch (err) {
      setNotice(formatApiError(err, "moderator").message);
    } finally {
      setBusyId(null);
    }
  }

  async function confirmReject(event: PartnerEvent, formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    const trimmed = rejectReason.trim();
    if (trimmed.length < 5) {
      setRejectError("Enter a brief reason (at least 5 characters) for the submitter.");
      return;
    }
    setBusyId(event.id);
    setRejectError("");
    setNotice("");
    try {
      await reviewPartnerEvent(event.id, { decision: "reject", reason: trimmed });
      setNotice(`“${event.title}” was rejected.`);
      setRejectingId(null);
      setRejectReason("");
      await queue.refetch();
    } catch (err) {
      setRejectError(formatApiError(err, "moderator").message);
    } finally {
      setBusyId(null);
    }
  }

  const pendingEvents = (queue.data ?? []).filter((item: PartnerEvent) => item.status === "pending");

  return (
    <SiteShell>
      <div className="wrap page event-admin-page">
        <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Moderator desk", href: "/admin/" }, { label: "Partner event review" }]} />
        <div className="head-row admin-events-heading">
          <div><p className="eyebrow">Moderator workspace</p><h1>Partner event review</h1></div>
          <div className="btn-row">
            <Link href="/calendar/">View public calendar</Link>
            {isSignedIn && (
              <button
                className="linkbtn"
                type="button"
                onClick={() => void signOut(basePath || "/")}
              >
                Sign out
              </button>
            )}
          </div>
        </div>
        <p className="lead">Review event details before publication. Only approved partner events appear on the public calendar.</p>
        {access.isLoading ? <div className="form-skeleton" role="status" aria-label="Checking moderator access"><span /><span /></div>
          : access.error ? <div className="alert alert-warn" role="alert"><strong>Moderator access could not be checked.</strong> <button className="linkbtn" type="button" onClick={() => void access.refetch()}>Retry</button></div>
          : !canReview ? (
            <section className="access-panel unauthorized-panel">
              <div className="access-icon"><ShieldCheck size={24} aria-hidden="true" /></div>
              <div>
                <p className="eyebrow">Restricted queue</p>
                <h2>Moderator access required</h2>
                <p>{access.data?.message || "This review queue is available only to verified partner moderators and administrators."}</p>
                <div className="btn-row">
                  <Link href="/sign-in" className="btn">Sign in as a moderator</Link>
                  <Link href="/admin/sign-in/" className="btn btn-outline">Moderator sign-in information</Link>
                </div>
              </div>
            </section>
          )
          : queue.isLoading ? <div className="event-skeleton" role="status" aria-label="Loading pending event submissions"><span /><span /></div>
          : queue.error ? <div className="alert alert-warn" role="alert"><strong>Submissions could not be loaded.</strong> <button className="linkbtn" type="button" onClick={() => void queue.refetch()}>Retry</button></div>
          : <>
            {notice && <div className="alert alert-info" role="status" aria-live="polite">{notice}</div>}
            <div className="queue-count" role="status"><span className="queue-count-num">{pendingEvents.length}</span><span>{pendingEvents.length === 1 ? "event awaiting review" : "events awaiting review"}</span></div>
            {pendingEvents.length ? <div className="review-queue">
              {pendingEvents.map((event: PartnerEvent) => (
                <article className="review-card" key={event.id}>
                  <div className="review-card-top"><span className="submission-status status-pending">Pending review</span><span className="small muted">Submitted {formatDate(event.createdAt)}</span></div>
                  <h2>{event.title}</h2><p className="calendar-org">{event.organizationName} · {event.organizationDomain}</p><p>{event.description}</p>
                  {event.intendedRoles.length > 0 && <p><strong>Intended for:</strong> {event.intendedRoles.join(", ")}</p>}
                  <dl className="review-facts">
                    <div><dt>When</dt><dd>{formatDateTime(event.startsAt, event.timeZone)} – {formatDateTime(event.endsAt, event.timeZone)}</dd></div>
                    <div><dt>Format</dt><dd>{formatLabel(event.format)}{event.location ? ` · ${event.location}` : ""}</dd></div>
                    <div><dt>Public details</dt><dd>{safeHttpsHref(event.eventUrl) ? <External href={safeHttpsHref(event.eventUrl)}>{event.eventUrl}</External> : "No valid HTTPS event link"}</dd></div>
                  </dl>
                  <div className="review-actions">
                    <button className="btn" type="button" disabled={busyId === event.id} onClick={() => void approve(event)}>
                      <Check size={17} aria-hidden="true" /> {busyId === event.id ? "Saving…" : "Approve event"}
                    </button>
                    {rejectingId !== event.id && (
                      <button
                        className="btn btn-danger-outline"
                        type="button"
                        disabled={busyId === event.id}
                        onClick={() => {
                          setRejectingId(event.id);
                          setRejectReason("");
                          setRejectError("");
                        }}
                      >
                        Reject
                      </button>
                    )}
                  </div>
                  {rejectingId === event.id && (
                    <form
                      className="reject-inline-form"
                      onSubmit={(formEvent) => void confirmReject(event, formEvent)}
                    >
                      <label className="label" htmlFor={`reject-reason-${event.id}`}>
                        Reason for submitter (not shown publicly)
                      </label>
                      <textarea
                        id={`reject-reason-${event.id}`}
                        className="input"
                        rows={3}
                        required
                        maxLength={1000}
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Explain what needs to change or why this event is outside calendar scope."
                      />
                      {rejectError && (
                        <p className="hint" role="alert">
                          {rejectError}
                        </p>
                      )}
                      <div className="btn-row">
                        <button className="btn btn-danger-outline" type="submit" disabled={busyId === event.id}>
                          {busyId === event.id ? "Saving…" : "Confirm rejection"}
                        </button>
                        <button
                          className="btn btn-outline"
                          type="button"
                          disabled={busyId === event.id}
                          onClick={() => {
                            setRejectingId(null);
                            setRejectReason("");
                            setRejectError("");
                          }}
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </article>
              ))}
            </div> : <div className="empty-panel"><Check size={23} aria-hidden="true" /><h2>The review queue is clear</h2><p>New partner submissions will appear here when they are ready for moderation.</p></div>}
          </>}
      </div>
    </SiteShell>
  );
}
