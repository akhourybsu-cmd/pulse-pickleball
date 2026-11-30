import { supabase } from "@/integrations/supabase/client";
import { matchHistoryPath } from "@/lib/navigation/matchLink";
import { publicAppUrl } from "@/lib/share";
import { formatDateEST } from "@/lib/utils";
import { guestNameKey, isMatchStepValid, type MatchWizardFormData, type PlayerSlot } from "./hooks/useMatchWizardSteps";

async function resolveGuests(userId: string, slots: PlayerSlot[]) {
  const ids = new Map<string, string>();
  const guests = slots.filter((slot) => slot.isGuest);
  if (!guests.length) return ids;

  const { data: saved, error } = await supabase
    .from("guest_players")
    .select("id, display_name")
    .eq("created_by", userId)
    .is("archived_at", null)
    .is("linked_user_id", null)
    .order("created_at", { ascending: false });
  if (error) throw error;

  const missing: { display_name: string; created_by: string }[] = [];
  for (const guest of guests) {
    const name = guest.guestName!.trim();
    const key = guestNameKey(name);
    const existing = (saved ?? []).find((candidate) => guest.guestPlayerId
      ? candidate.id === guest.guestPlayerId
      : guestNameKey(candidate.display_name) === key);
    if (existing) ids.set(key, existing.id);
    else if (guest.guestPlayerId) throw new Error(`${name} is no longer available. Pick another player.`);
    else missing.push({ display_name: name, created_by: userId });
  }
  if (!missing.length) return ids;

  const { data: created, error: insertError } = await supabase
    .from("guest_players")
    .insert(missing)
    .select("id, display_name");
  if (insertError) throw insertError;
  for (const guest of created ?? []) ids.set(guestNameKey(guest.display_name), guest.id);
  return ids;
}

type MatchSlot = {
  team: 1 | 2;
  player_id: string | null;
  guest_player_id: string | null;
  guest_note?: string;
};

async function rememberLocation(userId: string, location: MatchWizardFormData["customLocation"]) {
  if (!location) return;
  const usedAt = new Date().toISOString();
  const { error } = location.id
    ? await supabase.from("user_recent_locations").update({ used_at: usedAt }).eq("id", location.id)
    : await supabase.from("user_recent_locations").upsert({
        user_id: userId,
        name: location.name,
        city: location.city || null,
        state: location.state || null,
        used_at: usedAt,
      }, { onConflict: "user_id,name" });
  if (error) throw error;
}

async function notifyOpponents(
  id: string,
  userId: string,
  slots: MatchSlot[],
  match: { date: string; format: MatchWizardFormData["matchFormat"]; score: string; location: string | null },
) {
  const realPlayers = slots.filter((slot): slot is MatchSlot & { player_id: string } => !!slot.player_id);
  const submitterTeam = realPlayers.find((slot) => slot.player_id === userId)?.team;
  const opponents = realPlayers.filter((slot) => submitterTeam && slot.team !== submitterTeam);
  if (!opponents.length) return;

  const { data: profiles } = await supabase.from("profiles_public").select("id, display_name, full_name")
    .in("id", realPlayers.map((slot) => slot.player_id));
  const nameFor = (playerId: string) => {
    const profile = profiles?.find((candidate) => candidate.id === playerId);
    return profile?.display_name || profile?.full_name || "A player";
  };
  const verifyUrl = publicAppUrl(matchHistoryPath(id));
  const playedAt = formatDateEST(match.date, "EEEE, MMMM d, yyyy");
  await Promise.all(opponents.map(async (opponent) => {
    const partner = opponents.find((slot) => slot.player_id !== opponent.player_id);
    const { error } = await supabase.functions.invoke("send-transactional-email", {
      body: {
        templateName: "match-verification-request",
        recipientUserId: opponent.player_id,
        idempotencyKey: `match-verify-${id}-${opponent.player_id}`,
        templateData: {
          recipientName: nameFor(opponent.player_id).split(" ")[0],
          submittedByName: nameFor(userId),
          matchSummary: match.format === "singles" ? "Singles" : "Doubles",
          score: match.score,
          partner: partner ? nameFor(partner.player_id) : undefined,
          opponents: realPlayers.filter((slot) => slot.team === submitterTeam)
            .map((slot) => nameFor(slot.player_id)).join(" & "),
          playedAt,
          location: match.location || undefined,
          verifyUrl,
        },
      },
    });
    if (error) throw error;
  }));
}

export async function recordCasualMatch(form: MatchWizardFormData) {
  if (!isMatchStepValid("review", form)) throw new Error("Check both teams, the score, and the date.");
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) throw new Error("Sign in to save this match.");

  const guestIds = await resolveGuests(user.id, [...form.team1, ...form.team2]);
  const slots: MatchSlot[] = ([[1, form.team1], [2, form.team2]] as const)
    .flatMap(([team, players]) => players.map((slot) => {
      const guestId = slot.isGuest ? guestIds.get(guestNameKey(slot.guestName!)) : null;
      if (slot.isGuest && !guestId) throw new Error("One of your guests could not be saved. Try again.");
      return {
        team,
        player_id: slot.isGuest ? null : slot.playerId,
        guest_player_id: guestId ?? null,
        guest_note: slot.isGuest ? slot.guestNotes : undefined,
      };
    }));
  const team1Score = (form.winner === 1 ? form.winnerScore : form.loserScore)!;
  const team2Score = (form.winner === 2 ? form.winnerScore : form.loserScore)!;
  const location = form.customLocation?.name.trim() || null;
  const { data: id, error } = await supabase.rpc("record_casual_match", {
    p_match_date: form.matchDate,
    p_format: form.matchFormat,
    p_team1_score: team1Score,
    p_team2_score: team2Score,
    p_rating_eligible: form.updateRatings && guestIds.size === 0,
    p_location: location,
    p_slots: slots,
  });
  if (error) throw error;
  if (!id) throw new Error("The match could not be saved. Try again.");

  // The match and approvals are saved. Recents and emails cannot undo a successful save.
  void rememberLocation(user.id, form.customLocation).catch((err) => console.warn("Could not update recent location", err));
  void notifyOpponents(id, user.id, slots, {
    date: form.matchDate,
    format: form.matchFormat,
    score: `${team1Score}–${team2Score}`,
    location,
  }).catch((err) => console.warn("Could not send match verification email", err));

  return { id, userId: user.id, isParticipant: slots.some((slot) => slot.player_id === user.id) };
}
