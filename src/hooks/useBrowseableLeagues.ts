import { useQuery } from "@tanstack/react-query";
import { useAuthState } from "@/hooks/useAuthState";
import { supabase } from "@/integrations/supabase/client";
import { leagueErrorMessage } from "@/lib/leagues/data";
import type { League } from "@/lib/leagues/types";

export type BrowseableLeague = Pick<
  League,
  "id" | "name" | "description" | "location" | "league_type" | "branding" | "invite_code"
> & { registration_open: boolean };

export function useBrowseableLeagues(enabled: boolean) {
  const { user } = useAuthState();
  const query = useQuery({
    queryKey: ["browseable-leagues", user?.id],
    enabled: enabled && !!user,
    staleTime: 30_000,
    queryFn: async ({ signal }) => {
      const leagues: BrowseableLeague[] = [];
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await supabase
          .rpc("browse_league_invitations")
          .order("name")
          .order("id")
          .range(offset, offset + 499)
          .abortSignal(signal);
        if (error) throw error;
        const page = (data ?? []) as BrowseableLeague[];
        leagues.push(...page);
        if (page.length < 500) return leagues;
      }
    },
  });
  return {
    leagues: query.data ?? [],
    loading: !!user && enabled && query.isPending,
    error: query.error ? leagueErrorMessage(query.error) : null,
    retry: query.refetch,
  };
}
