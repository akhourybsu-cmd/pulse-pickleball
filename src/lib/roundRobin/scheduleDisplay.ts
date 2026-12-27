import {
  countsTowardScore,
  resolvedMatchLabel,
  type StandingsSeatRow,
} from "./standings";

const seats = ["a1", "a2", "b1", "b2"] as const;
export type ScheduleSeat = (typeof seats)[number];
export function hasAssignedPlayers(match: StandingsSeatRow) {
  const ids = seats.map(seat => {
    const player = match[`${seat}_player_id`];
    const guest = match[`${seat}_guest_id`];
    if (!!player === !!guest) return null;
    return player ? `p:${player}` : `g:${guest}`;
  });
  return !ids.includes(null) && new Set(ids).size === seats.length;
}

export function restingPlayers<T extends StandingsSeatRow>(matches: T[]) {
  const found = new Map<
    string,
    { id: string; match: T; seat: (typeof seats)[number] }
  >();
  for (const match of matches) {
    if (!match.is_bye || match.voided_at || match.superseded_by_schedule_id)
      continue;
    for (const seat of seats) {
      const id = match[`${seat}_player_id`] ?? match[`${seat}_guest_id`];
      if (id && !found.has(id)) found.set(id, { id, match, seat });
    }
  }
  return [...found.values()];
}

export function roundScheduleSummary(matches: StandingsSeatRow[]) {
  const current = matches.filter(
    (match) => !match.voided_at && !match.superseded_by_schedule_id
  );
  const courts = current.filter((match) => !match.is_bye);
  return {
    games: courts.length,
    scored: courts.filter(countsTowardScore).length,
    resolved: courts.filter((match) => match.abandoned).length,
    resting: restingPlayers(current).length,
  };
}

export function scheduleMatchLabel(
  match: StandingsSeatRow,
  round: number,
  currentRound: number,
  status: string
) {
  if (match.is_bye) return "Resting";
  const resolved = resolvedMatchLabel(match);
  if (resolved) return resolved;
  if (countsTowardScore(match)) return "Completed";
  if (status === "completed" || status === "voided") return "No result";
  if (!hasAssignedPlayers(match)) return "Awaiting players";
  if (status === "draft") return "Planned";
  return round === currentRound
    ? "Awaiting score"
    : round < currentRound
    ? "No result"
    : "Upcoming";
}

/** A planned matchup cannot be used after a withdrawal or a same-size swap.
 * Rest rows may use legacy mirrored seats. Only actual courts need four distinct
 * players, and nobody can play on two courts during the same round. */
export function draftCourtsReady(
  roster: { player_id: string | null; guest_player_id: string | null }[],
  rows: (StandingsSeatRow & { round_no: number; court_no: number })[],
  totalRounds: number
) {
  const identity = (player?: string | null, guest?: string | null) =>
    player ? "p:" + player : guest ? "g:" + guest : null;
  const active = new Set(roster.map(p => identity(p.player_id, p.guest_player_id)));
  if (active.size < 4 || active.has(null) || active.size !== roster.length || totalRounds < 1) return false;
  const assigned = new Set<string>();
  const played = new Map<number, Set<string>>();
  const courts = new Set<string>();
  for (const row of rows) {
    if (row.voided_at || row.superseded_by_schedule_id || row.abandoned) continue;
    if (row.round_no < 1 || row.round_no > totalRounds) return false;
    const round = played.get(row.round_no) ?? new Set<string>();
    if (!row.is_bye) {
      const court = row.round_no + "/" + row.court_no;
      if (!hasAssignedPlayers(row) || courts.has(court)) return false;
      courts.add(court);
      played.set(row.round_no, round);
    }
    for (const seat of seats) {
      const id = identity(row[`${seat}_player_id`], row[`${seat}_guest_id`]);
      if (!id) continue;
      if (!active.has(id)) return false;
      assigned.add(id);
      if (!row.is_bye) {
        if (round.has(id)) return false;
        round.add(id);
      }
    }
  }
  return played.size === totalRounds && assigned.size === active.size;
}
