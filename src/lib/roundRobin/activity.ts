import type { Json, Tables } from "@/integrations/supabase/types";
import { eventPlayerLabel, type ViewPlayer } from "./playerEventSnapshot";

export type EventActivity = Pick<Tables<"round_robin_audit">,
  "id" | "change_type" | "editor_id" | "created_at" | "reason" | "changes"
> & { editor_name?: string };

const labels: Record<string, string> = {
  event_create: "Event created", event_settings: "Event settings updated", event_start: "Event started",
  event_void: "Event voided", event_complete: "Event completed", round_close: "Round closed",
  player_add: "Player added", player_inactive: "Player marked inactive", player_substitute: "Player replaced",
  player_substitute_round: "One-round substitution", participant_replaced: "Player replaced",
  roster_adjusted: "Roster updated", courts_update: "Courts updated", rounds_update: "Rounds updated",
  schedule_edit: "Schedule edited", schedule_rebuild: "Schedule rebuilt",
  score_submit: "Score saved", score_edit: "Score corrected", match_void: "Result voided",
  match_delete: "Result deleted", rating_eligibility_change: "Rating eligibility changed",
};

// Canned database reasons add no context once the action is formatted.
const automaticReasons = new Set([
  "Event created", "Event started", "Event marked complete", "Event settings updated",
  "Round closed; next round activated", "Player added by organizer", "Draft player replaced",
  "Global substitute applied to future rounds", "Round-robin schedule rebuilt",
]);

const fields = {
  name: "Name", location: "Location", date: "Date", start_time: "Start time", notes: "Host note",
  num_courts: "Courts", num_rounds: "Rounds", games_per_player: "Games per player",
  rating_eligible: "Rated", allow_guests: "Guests allowed", max_players: "Player limit",
  equal_games: "Equal games", format: "Format", registration_mode: "Registration",
  registration_deadline: "Registration deadline", team1_score: "Team 1", team2_score: "Team 2",
};
type Data = { [key: string]: Json | undefined };
const object = (value: Json | undefined): Data =>
  value && typeof value === "object" && !Array.isArray(value) ? value : {};
const display = (v: Json | undefined) =>
  v === true ? "Yes" : v === false ? "No" : v == null || v === "" ? "None" : String(v);

function differences(before: Json | undefined, after: Json | undefined): string[] {
  const a = object(before), b = object(after);
  return Object.entries(fields).flatMap(([key, label]) => {
    if (a[key] === b[key] || b[key] === undefined || [a[key], b[key]].some(v => v && typeof v === "object")) return [];
    const value = (v: Json | undefined) => key === "registration_mode" ? display(v).replace(/_/g, " ") : display(v);
    return [`${label} · ${a[key] === undefined ? "" : value(a[key]) + " → "}${value(b[key])}`];
  });
}

/** Only render recognized fields. The underlying change may also carry request
 * IDs, whole schedule rows or private invite details. */
export function describeActivity(entry: Pick<EventActivity, "change_type" | "reason" | "changes">, players: ReadonlyMap<string, ViewPlayer>) {
  const type = entry.change_type;
  const change = object(entry.changes);
  const reason = entry.reason?.trim();
  const who = (seat: Json | undefined) => eventPlayerLabel(
    typeof seat === "string" ? players.get(seat.replace(/^[gp]:/, "")) : undefined,
  );
  let title = labels[type] ?? "Event updated";
  const details = differences(change.before, change.after);
  const round = change.round_no;
  const score = typeof change.team1_score === "number" && typeof change.team2_score === "number"
    ? `${change.team1_score}–${change.team2_score}` : null;
  if (score) title += " · " + score;

  if (type === "round_close" && typeof change.closed_round === "number") {
    title = `Round ${change.closed_round} closed`;
    if (typeof change.current_round === "number") details.push(`Round ${change.current_round} started`);
  } else if (type === "event_complete" && typeof change.synced_total === "number") {
    details.push(`${change.synced_total} scored · ${change.unscored ?? 0} unscored`);
  } else if (type === "player_substitute_round") {
    if (typeof round === "number") title = `Round ${round} substitution`;
    details.push(`${who(change.original_player_id ?? change.original_guest_id)} → ${who(change.replacement_player_id ?? change.replacement_guest_id)}`);
  } else if (type === "roster_adjusted" || type === "player_add" || type === "participant_replaced") {
    const command = object(change.command ?? change.substitution);
    const outgoing = command.outgoingSeatId ?? change.removed;
    const added = Array.isArray(change.players) ? change.players.map(p => {
      const person = object(p);
      return who(person.player_id ?? person.guest_player_id);
    }) : [];
    const incoming = command.incomingSeatId ? who(command.incomingSeatId) : added.join(", ");
    if (outgoing) {
      title = incoming ? "Player replaced" : "Player removed";
      details.push(incoming ? `${who(outgoing)} → ${incoming}` : who(outgoing));
      if (command.includeCurrent) details.push("Includes the current round");
      if (command.resolution === "abandon") details.push("Current game abandoned");
    } else if (added.length) {
      if (added.length > 1) title = `${added.length} players added`;
      else if (change.reactivated_count === 1) title = "Player reactivated";
      details.push(incoming);
    }
  } else if (type === "schedule_rebuild" && typeof change.regenerate_from_round === "number") {
    details.unshift(`From Round ${change.regenerate_from_round}`);
  } else if (type === "rating_eligibility_change" && typeof change.after === "boolean") {
    details.push(change.after ? "Rated" : "Unrated");
  }
  // Most reasons are automatically generated. Keep court references and
  // free-form notes, avoiding an echo of the summary.
  const court = type === "score_submit" && reason?.match(/^Score submitted for Round (\d+), Court (\d+)$/);
  if (court) details.push(`Round ${court[1]} · Court ${court[2]}`);
  else if (reason && !automaticReasons.has(reason)
    && reason !== `${change.added_count} players added by organizer`
    && reason !== `One-round substitution for Round ${round}`) {
    details.push(reason);
  }
  return { title, details };
}
