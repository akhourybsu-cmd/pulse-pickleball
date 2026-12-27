import { describe, expect, it } from "vitest";
import { completionReview } from "./completionReview";
import type { ReviewedCourt } from "./scoreSubmission";

const event = { id: "event", current_round: 2, num_rounds: 3, schedule_version: 7, status: "live", voided: false };
const court: ReviewedCourt = {
  id: "court", round_no: 2, court_no: 1, match_id: "saved", team1_score: 11, team2_score: 0,
  a1_player_id: "A", a2_guest_id: "B", b1_player_id: "C", b2_player_id: "D",
};

describe("event submission review", () => {
  it("separates excluded results, partial scores, and upcoming courts from the standings", () => {
    const rows = [
      { ...court, id: "future", round_no: 3, team1_score: null, team2_score: null },
      { ...court, id: "partial", court_no: 5, team2_score: null },
      { ...court, id: "void", voided_at: "yesterday" },
      { ...court, id: "replaced", superseded_by_schedule_id: "court" },
      { ...court, id: "bye", is_bye: true },
      { ...court, id: "excluded", court_no: 2, abandoned: true },
      court,
    ];
    const result = completionReview(event, rows);
    expect(result).toMatchObject({ scored: 1, excluded: 1, pending: 2, rounds: [
      { round: 2, scored: 1, excluded: 1, pending: [5] },
      { round: 3, scored: 0, excluded: 0, pending: [1] },
    ] });
    expect(rows[0].id).toBe("future");
    expect(completionReview(event, rows.slice().reverse()).key).toBe(result.key);
  });
  it("invalidates a review on edits with the same pending count", () => {
    const { key } = completionReview(event, [court]);
    for (const change of [{ team1_score: 15 }, { a2_guest_id: "other" }, { match_id: "changed" }, { abandoned: true }]) {
      expect(completionReview(event, [{ ...court, ...change }]).key).not.toBe(key);
    }
    for (const change of [{ id: "other" }, { schedule_version: 8 }, { current_round: 3 }, { voided: true }, { status: "completed" }]) {
      expect(completionReview({ ...event, ...change }, [court]).key).not.toBe(key);
    }
  });
});
