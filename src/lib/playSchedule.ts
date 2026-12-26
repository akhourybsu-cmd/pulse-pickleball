import { format, isSameDay, parseISO } from "date-fns";

// Round robins store local calendar and clock fields separately from UTC event timestamps.
export function roundRobinStart({ date, start_time }: { date: string; start_time?: string | null }) {
  return parseISO(start_time ? date + "T" + start_time : date);
}

type EventTime = { start_time: string; end_time: string | null; status: string | null };
type Registration = { status: string; event: EventTime | null };
type Listing = { id: string; legacy_table?: string | null; legacy_id?: string | null };

// Unified listings and their original games have independent IDs. Only follow
// an explicit relationship to a known route, never a table name as a path.
export function playEventPath({ id, legacy_table, legacy_id }: Listing) {
  if (legacy_id) {
    const key = encodeURIComponent(legacy_id);
    if (legacy_table === "round_robin_events") return "/round-robin/" + key;
    if (legacy_table === "events") return "/events/" + key;
    if (legacy_table === "leagues") return "/player/leagues/" + key;
  }
  return "/player/play/event/" + encodeURIComponent(id);
}

export function registrationPhase({ status, event }: Registration, now: Date) {
  if (status === "cancelled" || event?.status === "cancelled") return "cancelled";
  if (!event) return "unavailable";
  const start = new Date(event.start_time);
  if (!Number.isFinite(start.getTime())) return "unavailable";
  if (event.status === "completed" || status === "no_show" ||
    (event.end_time && new Date(event.end_time) <= now)) return "past";
  if (event.status === "in_progress") return "live";
  if (start > now) return "upcoming";
  // No end time is a common case. Keep today's session accessible during play.
  return event.end_time || isSameDay(start, now) ? "live" : "past";
}

export function groupRegistrations<T extends Registration>(registrations: T[], now: Date) {
  const groups: Record<"upcoming" | "past" | "cancelled" | "unavailable", T[]> =
    { upcoming: [], past: [], cancelled: [], unavailable: [] };
  for (const registration of registrations) {
    const phase = registrationPhase(registration, now);
    groups[phase === "live" ? "upcoming" : phase].push(registration);
  }
  const time = (r: Registration) => r.event ? Date.parse(r.event.start_time) : 0;
  groups.upcoming.sort((a, b) => time(a) - time(b));
  groups.past.sort((a, b) => time(b) - time(a));
  return groups;
}

export function eventTimeRange(event: Pick<EventTime, "start_time" | "end_time">) {
  const start = new Date(event.start_time);
  const end = event.end_time && new Date(event.end_time);
  const first = format(start, "h:mm a");
  if (!end || !Number.isFinite(end.getTime())) return first;
  return first + " – " + format(end, isSameDay(start, end) ? "h:mm a" : "MMM d, h:mm a");
}

export function eventPrice(event: { price: number | null; price_label?: string | null }) {
  if (event.price_label?.trim()) return event.price_label.trim();
  return event.price != null && event.price > 0
    ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: Number.isInteger(event.price) ? 0 : 2 }).format(event.price)
    : null;
}

export function registrationLabel(status: string) {
  switch (status) {
    case "checked_in": return "Checked in";
    case "confirmed": return "Confirmed";
    case "waitlisted": return "Waitlisted";
    case "pending": return "Pending";
    case "no_show": return "No show";
    case "cancelled": return "Cancelled";
    default: return "Check status";
  }
}
