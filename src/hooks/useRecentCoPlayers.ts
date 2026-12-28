import { useAuthState } from "@/hooks/useAuthState";
import { withAuthDeadline } from "@/lib/authDeadline";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface RecentCoPlayer {
  id: string;
  full_name: string;
  display_name: string | null;
  avatar_url: string | null;
  current_rating: number | null;
  gender: string | null;
  last_played_at: string;
}

/**
 * Players the current user has organized RRs with recently.
 * Used by the RR wizard player-picker "Recent" tab so organizers
 * can re-add the same crew without typing names.
 */
export function useRecentCoPlayers() {
  const { user, isAuthenticated } = useAuthState();
  const account = isAuthenticated ? user?.id : undefined;
  return useQuery({
    queryKey: ["recent-co-players", account],
    enabled: !!account,
    queryFn: () => withAuthDeadline(async (signal): Promise<RecentCoPlayer[]> => {
      if (!account) return [];

      // Recent RR events I organized
      const { data: events, error: eventsError } = await supabase
        .from("round_robin_events")
        .select("id, created_at")
        .eq("organizer_id", account)
        .order("created_at", { ascending: false })
        .limit(15)
        .abortSignal(signal);
      if (eventsError) throw eventsError;

      if (!events || events.length === 0) return [];
      const eventIds = events.map((e) => e.id);
      const eventDate = new Map(events.map((e) => [e.id, e.created_at]));

      const { data: players, error: playersError } = await supabase
        .from("round_robin_players")
        .select("player_id, event_id")
        .in("event_id", eventIds)
        .not("player_id", "is", null)
        .abortSignal(signal);
      if (playersError) throw playersError;

      if (!players || players.length === 0) return [];

      // Dedup, keep most recent
      const lastSeen = new Map<string, string>();
      for (const p of players) {
        if (!p.player_id || p.player_id === account) continue;
        const when = eventDate.get(p.event_id) ?? "";
        const prev = lastSeen.get(p.player_id);
        if (!prev || when > prev) lastSeen.set(p.player_id, when);
      }
      const ids = [...lastSeen.keys()];
      if (ids.length === 0) return [];

      const { data: profiles, error: profilesError } = await supabase
        .from("profiles_public")
        .select("id, full_name, display_name, avatar_url, current_rating, gender")
        .in("id", ids)
        .abortSignal(signal);
      if (profilesError) throw profilesError;

      return (profiles || [])
        .map((p) => ({
          ...p,
          last_played_at: lastSeen.get(p.id) ?? "",
        }))
        .sort((a, b) => b.last_played_at.localeCompare(a.last_played_at));
    }),
    staleTime: 60_000,
  });
}
