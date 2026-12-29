import { useState, type FormEvent } from "react";
import { Link } from "wouter";
import { useAuth } from "@/lib/auth";
import { Check, ShieldCheck } from "lucide-react";
import { basePath } from "@/App";
import {
  Breadcrumbs,
  External,
  safeHttpsHref,
  SiteShell,
} from "@/components/content-ui";
import {
  formatApiError,
  formatDate,
  reviewPartnerEvent,
  usePartnerAccess,
  usePartnerEventQueue,
} from "@/lib/site-data";
import {
  formatDateTime,
  formatLabel,
  type PartnerEvent,
} from "@/pages/calendar/calendar-utils";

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
