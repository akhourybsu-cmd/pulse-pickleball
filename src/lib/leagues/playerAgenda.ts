import { format } from "date-fns";
import { needsMatchAction } from "./operations";
import type { LeagueMatch, LeagueSession } from "./types";
import { upcomingLeagueDate } from "./upcoming";

export function matchTiming(match: LeagueMatch, session?: LeagueSession) {
  return {
    scheduled_time: match.scheduled_time,
    has_match_time: !!match.scheduled_time,
    session_date: session?.scheduled_date,
    session_start_time: session?.start_time,
  };
}

/** A manager preview can read unpublished draws. Keep the player surface consistent with membership access. */
export function visiblePlayerMatches(matches: LeagueMatch[], sessions: LeagueSession[]) {
  const visible = new Set(sessions.filter(s => s.status !== "draft").map(s => s.id));
  return matches.filter(m => !m.session_id || visible.has(m.session_id));
}

export function playerAgenda(
  matches: LeagueMatch[], sessions: LeagueSession[], playerId: string | null | undefined,
  canPlay: boolean, finished: boolean, now = new Date(),
) {
  const sessionsById = new Map(sessions.filter(s => s.status !== "draft").map(s => [s.id, s]));
  const assignments = new Map<string, LeagueMatch[]>();
  const upcoming: LeagueMatch[] = [];
  const confirmations: LeagueMatch[] = [];
  const past: LeagueMatch[] = [];
  const dates = new Map<string, number>();
  for (const m of matches) {
    const session = sessionsById.get(m.session_id ?? "");
    if (m.session_id && !session) continue;
    const time = upcomingLeagueDate(matchTiming(m, session));
    if (time) dates.set(m.id, time.getTime());
    if (session) {
      const assigned = assignments.get(session.id) ?? [];
      assigned.push(m);
      assignments.set(session.id, assigned);
    }
    if (finished || !needsMatchAction(m) || (session && session.status !== "published")) {
      past.push(m);
    } else if (canPlay && playerId && m.status === "score_submitted" && m.score_submitted_by !== playerId && !m.verified_by?.includes(playerId)) {
      confirmations.push(m);
    } else {
      upcoming.push(m);
    }
  }

  const byTime = (a: LeagueMatch, b: LeagueMatch, reverse = false) => {
    const missing = reverse ? -Infinity : Infinity;
    return ((dates.get(a.id) ?? missing) - (dates.get(b.id) ?? missing)) * (reverse ? -1 : 1)
      || (a.court_number ?? Infinity) - (b.court_number ?? Infinity) || a.id.localeCompare(b.id);
  };
  for (const assigned of assignments.values()) assigned.sort((a, b) => byTime(a, b));
  confirmations.sort((a, b) => byTime(a, b));
  upcoming.sort((a, b) => Number(b.status === "in_progress") - Number(a.status === "in_progress") || byTime(a, b));
  past.sort((a, b) => byTime(a, b, true));

  const today = format(now, "yyyy-MM-dd");
  const clock = format(now, "HH:mm:ss");
  const current = (s: LeagueSession) => !finished && s.status === "published" && (!s.scheduled_date ||
    s.scheduled_date > today || (s.scheduled_date === today && (!s.end_time || s.end_time > clock)));
  const visibleSessions = [...sessionsById.values()].sort((a, b) => {
    const order = Number(current(b)) - Number(current(a));
    if (order) return order;
    const date = (a.scheduled_date ?? "9999").localeCompare(b.scheduled_date ?? "9999")
      || (a.start_time ?? "99").localeCompare(b.start_time ?? "99");
    return (current(a) ? date : -date) || a.id.localeCompare(b.id);
  });
  const next = visibleSessions.filter(s => current(s) && s.scheduled_date);
  const nextSession = next.find(s => assignments.get(s.id)?.some(m => m.status === "scheduled" || m.status === "in_progress")) ?? next[0];
  return { sessionsById, visibleSessions, nextSession, assignments, confirmations, upcoming, past };
}
