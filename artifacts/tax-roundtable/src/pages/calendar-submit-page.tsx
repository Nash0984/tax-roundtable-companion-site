import { useState, type FormEvent } from "react";
import { Link } from "wouter";
import { useAuth } from "@/lib/auth";
import {
  Check,
  LogOut,
  MapPin,
  Monitor,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { basePath } from "@/App";
import {
  Breadcrumbs,
  safeHttpsHref,
  SiteShell,
} from "@/components/content-ui";
import {
  formatApiError,
  formatDate,
  submitPartnerEvent,
  useMyPartnerEvents,
  usePartnerAccess,
  useSiteData,
} from "@/lib/site-data";
import {
  formatLabel,
  localDateTimeToIso,
  type PartnerEvent,
} from "@/pages/calendar/calendar-utils";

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
              <div className="field"><label className="label" htmlFor="event-description">What will participants learn?</label><textarea className="input" id="event-description" required maxLength={1200} rows={4} aria-describedby="event-description-hint" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /><p className="hint" id="event-description-hint">This text becomes public if approved. Do not include taxpayer or client names, addresses, or other private attendee information. Automatic checks may miss some personal details.</p></div>
              <fieldset className="field role-audience-field" aria-describedby="event-roles-hint">
                <legend className="label">Who is this event for? (optional)</legend>
                <p className="hint" id="event-roles-hint">Choose every volunteer role the partner says the event serves. These labels appear with approved events.</p>
                {siteData?.trainingRoleOptions.length ? (
                  <div className="role-audience-options">
                    {siteData.trainingRoleOptions.map((trainingRole) => (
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
