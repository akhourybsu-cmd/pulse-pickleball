import { supabase } from "@/integrations/supabase/client";
import type { HistoryMatch } from "./matchHistory";

export type ScoreReview = Pick<HistoryMatch,
  "match_id" | "my_team" | "team1_score" | "team2_score" | "match_date" |
  "partner_name" | "opponent1_name" | "opponent2_name" | "court_name" | "is_ranked"
>;

export async function confirmMatchScore(match: ScoreReview, viewerId: string, pending: boolean, signal: AbortSignal) {
  if (pending) {
    const { data, error } = await supabase.rpc("confirm_pending_match_score", {
      p_match_id: match.match_id,
      p_player_id: viewerId,
      p_team: match.my_team,
      p_team1_score: match.team1_score,
      p_team2_score: match.team2_score,
    }).abortSignal(signal);
    if (error) throw error;
    if (data === "changed") return "changed";
    if (data !== "pending" && data !== "approved") throw new Error("Could not confirm this score.");
    return data;
  }
  const { error } = await supabase.rpc("verify_match", { p_match_id: match.match_id }).abortSignal(signal);
  if (error) throw error;
  return "verified";
}
