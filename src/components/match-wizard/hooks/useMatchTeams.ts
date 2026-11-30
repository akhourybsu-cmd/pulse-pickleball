import { useQuery } from "@tanstack/react-query";
import { useAuthState } from "@/hooks/useAuthState";
import { supabase } from "@/integrations/supabase/client";
import type { MatchWizardFormData, PlayerSlot } from "./useMatchWizardSteps";

export function useMatchTeams(form: MatchWizardFormData) {
  const { user } = useAuthState();
  const ids = [...new Set([...form.team1, ...form.team2].flatMap((slot) =>
    slot.playerId && slot.playerId !== user?.id ? [slot.playerId] : [],
  ))].sort();
  const { data } = useQuery({
    queryKey: ["match-entry-player-names", ids],
    enabled: ids.length > 0,
    queryFn: async () => {
      const { data: profiles, error } = await supabase.from("profiles_public")
        .select("id, display_name, full_name").in("id", ids);
      if (error) throw error;
      return profiles;
    },
  });
  const team = (slots: PlayerSlot[]) => slots.map((slot) => {
    const profile = data?.find((candidate) => candidate.id === slot.playerId);
    return {
      name: slot.isGuest ? slot.guestName || "Guest" : slot.playerId === user?.id ? "You" :
        profile?.display_name || profile?.full_name || "Player",
      isGuest: slot.isGuest,
    };
  });
  return [team(form.team1), team(form.team2)] as const;
}
