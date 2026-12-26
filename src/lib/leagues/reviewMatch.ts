import { supabase } from "@/integrations/supabase/client";
import { withAuthDeadline } from "@/lib/authDeadline";
import type { LeagueMatch } from "./types";

type Review =
  | { action: "submit" | "resolve"; a: number; b: number; reason?: string }
  | { action: "confirm" }
  | { action: "dispute"; reason: string }
  | { action: "forfeit"; winner: string; reason: string };

export function reviewConflict(error: unknown) {
  return error != null && typeof error === "object" && "code" in error && error.code === "40001";
}

export async function reviewMatch(match: LeagueMatch, review: Review) {
  const { data, error } = await withAuthDeadline(signal => supabase.rpc("apply_league_match_review", {
    p_match_id: match.id,
    p_expected_updated_at: match.updated_at,
    p_action: review.action,
    p_team_a_score: "a" in review ? review.a : match.team_a_score,
    p_team_b_score: "b" in review ? review.b : match.team_b_score,
    p_reason: "reason" in review ? review.reason?.trim() || null : null,
    p_winner_team_id: "winner" in review ? review.winner : null,
  }).abortSignal(signal));
  if (error) throw error;
  if (data !== true) throw new Error("Couldn’t verify the change. Refresh the match before trying again.");
}
