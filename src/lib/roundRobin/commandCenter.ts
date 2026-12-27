import { hasAssignedPlayers } from './scheduleDisplay';
import { roundProgress } from './roundProgress';
import type { StandingsSeatRow } from './standings';

export interface CommandMatch extends StandingsSeatRow {
  id: string;
  round_no: number;
  court_no: number;
  is_bye: boolean;
  team1_score: number | null;
  team2_score: number | null;
  abandoned?: boolean | null;
  abandoned_reason?: string | null;
  voided_at?: string | null;
  superseded_by_schedule_id?: string | null;
  match_id?: string | null;
  team1: string[];
  team2: string[];
}

/** Mutations advance consecutive rounds; browsing can still inspect sparse history. */
export function commandRoundAction(rounds: number[], currentRound: number, totalRounds: number) {
  if (!rounds.includes(currentRound)) return null;
  if (rounds.some(round => round > totalRounds)) return null;
  if (currentRound < totalRounds && rounds.includes(currentRound + 1)) return 'advance';
  if (currentRound === totalRounds) return 'complete';
  return null;
}

/** Skip results, bye rows and incomplete lineups. Wrap without losing the current draft. */
export function nextScoringCourt(courts: CommandMatch[], currentRound: number, after = -1) {
  for (let step = 1; step <= courts.length; step++) {
    const index = (after + step) % courts.length;
    if (index !== after && canScoreCommandMatch(courts[index], 'live', currentRound, false)) return index;
  }
  return -1;
}

/** Only saved, canonical rounds belong in the host's navigation. */
export function commandSchedule(matches: CommandMatch[], currentRound: number) {
  const active = matches.filter(match => !match.voided_at && !match.superseded_by_schedule_id);
  const rounds = [...new Set(active.map(match => match.round_no))].sort((a, b) => a - b);
  return {
    matches: active,
    rounds,
    nextRound: rounds.find(round => round > currentRound) ?? null,
    progress: roundProgress(active.filter(match => match.round_no === currentRound)),
  };
}

export function canScoreCommandMatch(match: Omit<CommandMatch, 'team1' | 'team2'>, status: string, currentRound: number, voided: boolean) {
  return !voided && status === 'live' && match.round_no === currentRound && !match.is_bye &&
    !match.abandoned && !match.voided_at && !match.superseded_by_schedule_id &&
    !match.match_id && match.team1_score === null && match.team2_score === null && hasAssignedPlayers(match);
}
