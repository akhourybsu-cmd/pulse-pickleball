import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthState } from "@/hooks/useAuthState";
import type { League } from "@/lib/leagues/types";
import type { SeasonProgress } from "@/lib/leagues/seasonSetup";
import { supportsTeams } from "@/lib/leagues/standings";

/** Read only counts for the displayed season. A failed count must not look like an empty roster. */
export function useLeagueSeasonProgress(league: League | null, seasonId: string) {
  const { user } = useAuthState();
  return useQuery({
    queryKey: ["league-progress", user?.id, league?.id, seasonId, league?.league_type],
    enabled: !!user && !!league && !!seasonId,
    staleTime: 30_000,
    queryFn: async ({ signal }): Promise<SeasonProgress> => {
      if (!league || !seasonId) throw new Error("Choose a season.");
      const ladder = league.league_type === "ladder";
      const count = async (table: string, scope?: "roster" | "active" | "published" | "scheduled" | "draw") => {
        let q = supabase.from(table as never).select("id", { count: "exact", head: true })
          .eq("league_id", league.id).eq("season_id", seasonId);
        if (scope === "roster") q = q.eq("status", "active").neq("role", "manager");
        if (scope === "active") q = q.eq("status", "active");
        if (scope === "published") q = q.in("status", ["published", "completed"]);
        if (scope === "draw") q = q.neq("status", "invalidated");
        if (scope === "scheduled") q = q.neq("status", "canceled");
        const { count, error } = await q.abortSignal(signal);
        if (error) throw error;
        if (count == null) throw new Error("Couldn’t check this season’s progress.");
        return count;
      };
      const [members, teams, sessions, published, configured, started] = await Promise.all([
        count("league_members", "roster"),
        supportsTeams(league.league_type) ? count("league_teams", "active") : 0,
        count("league_sessions", "scheduled"),
        ladder ? 0 : count("league_sessions", "published"),
        ladder ? count("ladder_settings") : 0,
        ladder ? count("ladder_batches", "draw") : count("league_matches", "scheduled"),
      ]);
      return { members, teams, sessions, published, configured: configured > 0, started: started > 0 };
    },
  });
}
