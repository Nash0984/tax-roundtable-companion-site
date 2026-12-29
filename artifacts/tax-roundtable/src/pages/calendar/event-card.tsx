import { useState } from "react";
import { CalendarDays, Clock3, MapPin } from "lucide-react";
import { External, safeHttpsHref } from "@/components/content-ui";
import {
  addEventToGoogleCalendar,
  WorkspaceConfirmDialog,
} from "@/components/workspace-export";
import {
  formatDateTime,
  formatEventDatePart,
  formatLabel,
  type PartnerEvent,
} from "@/pages/calendar/calendar-utils";

export function EventCard({ event }: { event: PartnerEvent }) {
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
