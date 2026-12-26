import type { LeagueMatch, LeagueSession } from "./types";
import { needsMatchAction } from "./operations";

export type MatchFilter = "all" | "open" | "needs_review" | "score_submitted" | "disputed" | "done";
export function matchesFilter(match: LeagueMatch, filter: MatchFilter) {
  if (filter === "all") return true;
  if (filter === "open") return match.status === "scheduled" || match.status === "in_progress";
  if (filter === "needs_review") return match.status === "disputed" || match.status === "score_submitted";
  if (filter === "done") return !needsMatchAction(match);
  return match.status === filter;
}

/** The visible order and Save & next share the same filtered session and court order. */
export function matchQueue(visible: LeagueMatch[], sessions: LeagueSession[], collapsed: Record<string, boolean> = {}) {
  const groups = new Map<string, LeagueMatch[]>();
  const sessionsByKey = new Map(sessions.map(s => ["session:" + s.id, s]));
  for (const m of visible) {
    const key = m.session_id ? "session:" + m.session_id : m.scheduled_time
      ? "day:" + m.scheduled_time.slice(0, 10) : "unscheduled";
    const list = groups.get(key) ?? [];
    list.push(m);
    groups.set(key, list);
  }
  for (const list of groups.values()) {
    list.sort((a, b) => (a.court_number ?? Infinity) - (b.court_number ?? Infinity)
      || (a.scheduled_time ?? "").localeCompare(b.scheduled_time ?? "") || a.id.localeCompare(b.id));
  }
  const date = (key: string) => {
    if (key.startsWith("day:")) return key.slice(4);
    const s = sessionsByKey.get(key);
    return s ? (s.scheduled_date ?? "9999-12-31") + (s.start_time ?? "") : "9999-12-32";
  };
  const dayKeys = [...groups.keys()].sort((a, b) => date(a).localeCompare(date(b)) || a.localeCompare(b));
  const ordered = dayKeys.filter(key => !collapsed[key]).flatMap(key => groups.get(key)!);
  return { groups, dayKeys, ordered };
}
