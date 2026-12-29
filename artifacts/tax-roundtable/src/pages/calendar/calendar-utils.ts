import { type PartnerCalendarEvent } from "@/lib/site-data";

export type PartnerEvent = PartnerCalendarEvent;

export function formatDateTime(iso: string, timeZone: string) {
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

export function formatEventDatePart(iso: string, timeZone: string, part: "month" | "day") {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  try {
    return new Intl.DateTimeFormat("en-US", { month: part === "month" ? "short" : undefined, day: part === "day" ? "2-digit" : undefined, timeZone: timeZone || undefined }).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-US", { month: part === "month" ? "short" : undefined, day: part === "day" ? "2-digit" : undefined }).format(date);
  }
}

export function localDateTimeToIso(value: string, timeZone: string) {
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

export function formatLabel(format: PartnerEvent["format"]) {
  if (format === "online") return "Online";
  if (format === "in_person") return "In person";
  return "Hybrid";
}
