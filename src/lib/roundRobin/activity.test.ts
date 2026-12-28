import { expect, it } from "vitest";
import { describeActivity, type EventActivity } from "./activity";
import { buildPlayerEventSnapshot } from "./playerEventSnapshot";

const { byId } = buildPlayerEventSnapshot([
  { id: "1", active: false, player_id: "alex", guest_player_id: null, profiles: { display_name: "Alex" } },
  { id: "2", active: true, player_id: null, guest_player_id: "quinn", profiles: null, guest_name: "Quinn" },
], []);
const show = (change_type: string, changes: EventActivity["changes"], reason: string | null = null) =>
  describeActivity({ change_type, changes, reason }, byId);

it("explains draft and live roster edits using the same guest and former player names as the schedule", () => {
  expect(show("roster_adjusted", { removed: "p:alex", players: [{ guest_player_id: "quinn" }] }))
    .toEqual({ title: "Player replaced", details: ["Alex → Quinn (G)"] });
  expect(show("roster_adjusted", { command: { outgoingSeatId: "p:alex", resolution: "abandon" } }))
    .toEqual({ title: "Player removed", details: ["Alex", "Current game abandoned"] });
  expect(show("player_substitute_round", { round_no: 3, original_player_id: "alex", replacement_guest_id: "quinn" }))
    .toEqual({ title: "Round 3 substitution", details: ["Alex → Quinn (G)"] });
});
it("keeps zero and false, ignores unchanged settings and hides internal fields", () => {
  expect(show("event_settings", {
    before: { allow_guests: true, num_rounds: 3, name: "Fall" },
    after: { allow_guests: false, num_rounds: 0, name: "Fall", schedule_version: 3, invite_code: "hidden" },
  }).details).toEqual(["Rounds · 3 → 0", "Guests allowed · Yes → No"]);
  expect(show("rating_eligibility_change", { before: true, after: false }).details).toEqual(["Unrated"]);
  expect(show("score_submit", { team1_score: 0, team2_score: 11 }).title).toBe("Score saved · 0–11");
});
it("keeps custom reasons and falls back gracefully for older log entries", () => {
  expect(show("unrecognized_change", null, "Rain delay")).toEqual({ title: "Event updated", details: ["Rain delay"] });
  expect(show("schedule_edit", { before: { a1: "uuid" }, after: { team_a: ["uuid"] } }, "Rotated partners").details)
    .toEqual(["Rotated partners"]);
});
