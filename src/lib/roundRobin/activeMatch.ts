/** Collect the host's decision before changing a current court. A saved
 * result still needs to be preserved. A cancelled game is already resolved. */
export interface LiveMatchRow {
  id: string;
  round_no: number;
  court_no: number;
  is_bye?: boolean | null;
  abandoned?: boolean | null;
  voided_at?: string | null;
  superseded_by_schedule_id?: string | null;
  team1_score?: number | null;
  team2_score?: number | null;
  a1_player_id?: string | null;
  a2_player_id?: string | null;
  b1_player_id?: string | null;
  b2_player_id?: string | null;
  a1_guest_id?: string | null;
  a2_guest_id?: string | null;
  b1_guest_id?: string | null;
  b2_guest_id?: string | null;
}

/** Identity of the roster member being removed / substituted out. */
export interface ParticipantIdentity {
  playerId?: string | null;
  guestPlayerId?: string | null;
}

export interface LiveMatchInfo {
  match: LiveMatchRow;
  /** True when both team scores are already recorded on the live match. */
  isScored: boolean;
}

function rowHoldsIdentity(row: LiveMatchRow, identity: ParticipantIdentity): boolean {
  const pid = identity.playerId ?? null;
  const gid = identity.guestPlayerId ?? null;
  if (pid) {
    if (
      row.a1_player_id === pid ||
      row.a2_player_id === pid ||
      row.b1_player_id === pid ||
      row.b2_player_id === pid
    ) {
      return true;
    }
  }
  if (gid) {
    if (
      row.a1_guest_id === gid ||
      row.a2_guest_id === gid ||
      row.b1_guest_id === gid ||
      row.b2_guest_id === gid
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Find the live (current-round, canonical, non-bye) match that the given
 * participant is seated in, or null when they aren't in one — in which case a
 * remove/substitute needs no active-match resolution and can proceed directly.
 *
 * A participant with neither a `playerId` nor a `guestPlayerId` can't be
 * matched to any seat, so this returns null (the caller should treat that as
 * "not in a live match").
 */
export function findParticipantLiveMatch(
  schedule: LiveMatchRow[],
  currentRound: number | null | undefined,
  identity: ParticipantIdentity,
): LiveMatchInfo | null {
  const round = currentRound ?? 1;
  if (!identity.playerId && !identity.guestPlayerId) return null;

  for (const row of schedule) {
    if (row.round_no !== round) continue;
    if (row.is_bye || row.abandoned) continue;
    if (row.voided_at != null) continue;
    if (row.superseded_by_schedule_id != null) continue;
    if (!rowHoldsIdentity(row, identity)) continue;

    return {
      match: row,
      isScored: row.team1_score != null && row.team2_score != null,
    };
  }
  return null;
}

export type ActiveMatchResolutionKind =
  | "keep_current"
  | "finish_and_record"
  | "restart_with_substitute"
  | "abandon";
