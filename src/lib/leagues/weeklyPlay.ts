import { addWeeks, format, parseISO } from "date-fns";
import type { LeagueMatch, LeagueSession } from "./types";

/** Match the score submission rule. Legacy session-only kickoff times use UTC on the server. */
export function scoringOpensAt(match: LeagueMatch, session?: LeagueSession) {
  if (match.status !== "scheduled" && match.status !== "in_progress") return null;
  const raw =
    match.scheduled_time ||
    (session?.scheduled_date && session.scheduled_date + "T" + (session.start_time || "00:00") + "Z");
  if (!raw) return null;
  const stamp = Date.parse(raw);
  return Number.isFinite(stamp) ? stamp : null;
}

export function sessionProgress(matches: LeagueMatch[]) {
  let confirmed = 0,
    review = 0,
    scheduled = 0;
  for (const match of matches) {
    switch (match.status) {
      case "canceled":
        break;
      case "verified":
      case "forfeit":
        confirmed++;
        break;
      case "score_submitted":
      case "disputed":
        review++;
        break;
      default:
        scheduled++;
    }
  }
  return { confirmed, review, scheduled, total: confirmed + review + scheduled };
}

export function openSession(session: LeagueSession) {
  return session.status === "published" || session.status === "draft";
}

/** Keep today's courts and upcoming dates first, then undated and older sessions. */
export function sessionOrder(sessions: LeagueSession[], now = new Date()) {
  const today = format(now, "yyyy-MM-dd");
  const time = format(now, "HH:mm:ss");
  const group = (s: LeagueSession) => {
    if (!openSession(s)) return 3;
    if (!s.scheduled_date) return 1;
    if (s.scheduled_date < today || (s.scheduled_date === today && s.end_time && s.end_time <= time)) return 2;
    return 0;
  };
  return [...sessions].sort((a, b) => {
    const order = group(a) - group(b);
    if (order) return order;
    const date =
      (a.scheduled_date ?? "").localeCompare(b.scheduled_date ?? "") ||
      (a.start_time ?? "99").localeCompare(b.start_time ?? "99");
    return (group(a) >= 2 ? -date : date) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
  });
}

/** Only copy the schedule. Every new week starts with an empty draw and private draft. */
export function nextWeek(session: LeagueSession) {
  const numbered = /\bweek\s*#?\s*(\d+)\b/i;
  return {
    name: numbered.test(session.name)
      ? session.name.replace(numbered, (_, number) => "Week " + (Number(number) + 1))
      : session.name,
    scheduled_date: session.scheduled_date
      ? format(addWeeks(parseISO(session.scheduled_date), 1), "yyyy-MM-dd")
      : null,
    start_time: session.start_time,
    end_time: session.end_time,
    court_count: session.court_count,
    location: session.location,
    status: "draft" as const,
  };
}

type Slot = Pick<
  LeagueMatch,
  | "session_id"
  | "scheduled_time"
  | "court_number"
  | "team_a_id"
  | "team_b_id"
  | "player_a_id"
  | "player_b_id"
  | "player_c_id"
  | "player_d_id"
  | "status"
>;

const players = (m: Slot) => [m.player_a_id, m.player_b_id, m.player_c_id, m.player_d_id];
const teams = (m: Slot) => [m.team_a_id, m.team_b_id];

/** Untimed games can run back-to-back. Do not treat a session start as a reserved time slot. */
export function matchScheduleConflict(slot: Slot, matches: LeagueMatch[], original?: LeagueMatch | null) {
  if (!slot.scheduled_time || slot.status === "canceled") return null;
  const start = new Date(slot.scheduled_time).getTime();
  const sameTime =
    original?.scheduled_time &&
    new Date(original.scheduled_time).getTime() === start &&
    original.status !== "canceled";
  const entrants = players(slot).filter((id) => id && !(sameTime && players(original).includes(id)));
  const opponents = teams(slot).filter((id) => id && !(sameTime && teams(original).includes(id)));
  for (const other of matches) {
    if (
      other.id === original?.id ||
      other.status === "canceled" ||
      !other.scheduled_time ||
      new Date(other.scheduled_time).getTime() !== start
    )
      continue;
    if (
      slot.court_number &&
      slot.session_id === other.session_id &&
      slot.court_number === other.court_number &&
      !(sameTime && original.court_number === slot.court_number && original.session_id === slot.session_id)
    ) {
      return `Court ${slot.court_number} already has a match at this time. Choose another court or start time.`;
    }
    if (teams(other).some((id) => opponents.includes(id)))
      return "A team is already scheduled at this time. Check the teams or choose another time.";
    if (players(other).some((id) => entrants.includes(id)))
      return "A player is already scheduled at this time. Check the lineup or choose another time.";
  }
  return null;
}
