import { hasAssignedPlayers } from "./scheduleDisplay";

interface Assignment {
  round_no: number;
  court_no: number;
  is_bye: boolean;
  a1_player_id: string | null;
  a2_player_id: string | null;
  b1_player_id: string | null;
  b2_player_id: string | null;
  a1_guest_id: string | null;
  a2_guest_id: string | null;
  b1_guest_id: string | null;
  b2_guest_id: string | null;
  completed: boolean;
  abandoned?: boolean | null;
  voided_at?: string | null;
  superseded_by_schedule_id?: string | null;
}

/** Read the saved assignments without advancing the event or predicting pairings. */
export function playerRoundFocus<T extends Assignment>(schedule: T[], ids: Set<string>, round: number) {
  const includesPlayer = (match: T) => [
    match.a1_player_id, match.a2_player_id, match.b1_player_id, match.b2_player_id,
    match.a1_guest_id, match.a2_guest_id, match.b1_guest_id, match.b2_guest_id,
  ].some(id => id != null && ids.has(id));
  const isRest = (match: T) => match.is_bye || !(match.a1_player_id ?? match.a1_guest_id)
    || !(match.b1_player_id ?? match.b1_guest_id)
    || (match.a1_player_id ?? match.a1_guest_id) === (match.b1_player_id ?? match.b1_guest_id);
  const mine = schedule.filter(match => includesPlayer(match) && !match.voided_at && !match.superseded_by_schedule_id);
  const now = mine.filter(match => match.round_no === round);
  // An explicit full court wins over an overlapping rest or replaced assignment.
  // Keep legacy rest encodings for schedules made before is_bye was introduced.
  const playable = (match: T) => !isRest(match) && hasAssignedPlayers(match);
  const current = now.find(match => playable(match) && !match.abandoned)
    ?? now.find(match => match.abandoned) ?? now.find(isRest);
  const next = mine.filter(match => match.round_no > round && playable(match) && !match.completed && !match.abandoned)
    .sort((a, b) => a.round_no - b.round_no || a.court_no - b.court_no)[0];
  const onTeamA = current && [current.a1_player_id, current.a2_player_id, current.a1_guest_id, current.a2_guest_id]
    .some(id => id != null && ids.has(id));
  return { current, next, onTeamA, resting: current ? isRest(current) : false };
}
