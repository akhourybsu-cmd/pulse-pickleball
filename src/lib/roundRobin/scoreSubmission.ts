import type { StandingsSeatRow } from "./standings";

export interface ScoreDraft {
  team1_score?: number;
  team2_score?: number;
  error?: string;
}

export interface ReviewedCourt extends StandingsSeatRow {
  id: string;
  round_no: number;
  court_no: number;
  match_id: string | null;
  team1_score: number | null;
  team2_score: number | null;
}

/** Keep an empty field distinct from a deliberate shutout. */
export function scoreValidation(a: number | "" | undefined, b: number | "" | undefined) {
  if ([a, b].some(score => typeof score === "number" &&
      (!Number.isInteger(score) || score < 0 || score > 99))) {
    return { valid: false, message: "Use whole numbers from 0 to 99." };
  }
  if (typeof a !== "number" || typeof b !== "number") return { valid: false, message: null };
  if (Math.abs(a - b) < 2) return { valid: false, message: "The winning team must lead by at least 2 points." };
  return { valid: true, message: null };
}

export function scoreSubmission(match: ReviewedCourt, version: number, first: number, second: number) {
  const { valid, message } = scoreValidation(first, second);
  if (!valid) throw new Error(message ?? "Enter scores for both teams.");
  return {
    p_schedule_id: match.id,
    p_team1_score: first,
    p_team2_score: second,
    p_expected_schedule_version: version,
    p_expected_match_id: match.match_id,
    p_expected_team1_score: match.team1_score,
    p_expected_team2_score: match.team2_score,
  };
}

// A refresh can replace the objects without changing the court. Changing a
// seat, the recorded result or its history link requires a new review.
export function courtReviewKey(match: ReviewedCourt, version?: number) {
  return JSON.stringify([
    version, match.id, match.round_no, match.court_no,
    match.a1_player_id, match.a1_guest_id, match.a2_player_id, match.a2_guest_id,
    match.b1_player_id, match.b1_guest_id, match.b2_player_id, match.b2_guest_id,
    match.match_id, match.team1_score, match.team2_score,
  ]);
}

export type CourtDrafts = Record<string, ScoreDraft & { courtKey: string }>;

// A roster update can bump the event version while a host is typing on an
// unchanged court. Carry the draft only while the assignment and result match.
// The write still checks the current schedule version in scoreSubmission.
export function currentCourtDrafts(
  drafts: CourtDrafts, courts: ReviewedCourt[],
): CourtDrafts {
  const ids = Object.keys(drafts);
  if (!ids.length) return drafts;
  const current: CourtDrafts = {};
  for (const court of courts) {
    const draft = drafts[court.id];
    if (draft && !court.abandoned && !court.voided_at && !court.superseded_by_schedule_id &&
        draft.courtKey === courtReviewKey(court)) current[court.id] = draft;
  }
  return Object.keys(current).length === ids.length ? drafts : current;
}
