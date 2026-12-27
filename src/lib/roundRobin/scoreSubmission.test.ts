import { describe, expect, it } from "vitest";
import { courtReviewKey, currentCourtDrafts, scoreSubmission, scoreValidation } from "./scoreSubmission";

const court = {
  id: "game", round_no: 1, court_no: 2, match_id: null, team1_score: null, team2_score: null,
  a1_player_id: "a", a2_player_id: "b", b1_player_id: "c", b2_guest_id: "guest",
};

describe("round robin score submission", () => {
  it("keeps a score in progress only on unchanged courts across a new schedule version", () => {
    const other = { ...court, id: "other", court_no: 1 };
    const one = { courtKey: courtReviewKey(court), team1_score: 11, team2_score: 0 };
    const drafts = { game: one, other: { courtKey: courtReviewKey(other), team1_score: 15 } };
    expect(currentCourtDrafts(drafts, [court, { ...other, b2_guest_id: "replacement" }])).toEqual({ game: one });
    expect(scoreSubmission(court, 8, one.team1_score, one.team2_score)).toMatchObject({ p_expected_schedule_version: 8 });
    for (const changed of [{ team2_score: 4 }, { match_id: "saved" }, { round_no: 3 }, { abandoned: true },
      { a1_player_id: "sub" }, { b2_guest_id: null, b2_player_id: "profile" }]) {
      expect(currentCourtDrafts(drafts, [{ ...court, ...changed }])).toEqual({});
    }
  });

  it("distinguishes an empty field from a shutout", () => {
    expect(scoreValidation("", 11)).toEqual({ valid: false, message: null });
    expect(scoreValidation(11, undefined)).toEqual({ valid: false, message: null });
    expect(scoreValidation(0, 11).valid).toBe(true);
    expect(scoreValidation(99, 97).valid).toBe(true);
  });

  it.each([[11, 11], [11, 10], [7, 8], [11.5, 4], [100, 1], [11, -1], [NaN, 11]])(
    "rejects %s vs %s before making a request", (a, b) => {
      const validation = scoreValidation(a, b);
      expect(validation.valid).toBe(false);
      expect(validation.message).toBeTruthy();
      expect(() => scoreSubmission(court, 1, a, b)).toThrow(validation.message!);
    }
  );

  it("sends explicit nulls for new scores and the reviewed result for a correction", () => {
    expect(scoreSubmission(court, 7, 11, 0)).toEqual({
      p_schedule_id: "game", p_expected_schedule_version: 7,
      p_team1_score: 11, p_team2_score: 0,
      p_expected_match_id: null, p_expected_team1_score: null, p_expected_team2_score: null,
    });
    const saved = { ...court, match_id: "history", team1_score: 11, team2_score: 0 };
    expect(scoreSubmission(saved, 7, 11, 8)).toMatchObject({
      p_team1_score: 11, p_team2_score: 8,
      p_expected_match_id: "history", p_expected_team1_score: 11, p_expected_team2_score: 0,
    });
  });
});
