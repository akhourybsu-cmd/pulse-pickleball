import { describe, expect, it } from "vitest";
import {
  getInitialFormData, isMatchStepValid, MATCH_STEPS, SCORE_PRESETS,
} from "../../src/components/match-wizard/hooks/useMatchWizardSteps";

describe("casual doubles entry", () => {
  it("starts at the lineup, prefills a signed-in player once, and allows a replacement", () => {
    const draft = getInitialFormData("self");
    expect(MATCH_STEPS.map(step => step.id)).toEqual(["players", "score", "date-location", "review"]);
    expect([...draft.team1, ...draft.team2].map(slot => slot.playerId)).toEqual(["self", null, null, null]);
    expect(isMatchStepValid("players", draft)).toBe(false);
    draft.team1[1].playerId = "self";
    draft.team2[0].playerId = "third";
    draft.team2[1].playerId = "fourth";
    expect(isMatchStepValid("players", draft)).toBe(false);
    draft.team1[1].playerId = "second";
    draft.team1[0].playerId = "first";
    expect(isMatchStepValid("players", draft)).toBe(true);
    expect(getInitialFormData().team1[0].playerId).toBeNull();
  });

  it("keeps a guest-only lineup on the player step until someone can confirm", () => {
    const draft = getInitialFormData();
    const guest = (guestName: string) => ({ isGuest: true, playerId: null, guestName });
    draft.team1 = [guest("A"), guest("B")];
    draft.team2 = [guest("C"), guest("D")];
    expect(isMatchStepValid("players", draft)).toBe(false);
    draft.team1[0] = { playerId: "first", isGuest: false };
    expect(isMatchStepValid("players", draft)).toBe(true);
  });

  it.each(SCORE_PRESETS)("requires a two point margin at %i", score => {
    const draft = getInitialFormData();
    draft.winner = 2;
    draft.scorePreset = score;
    draft.winnerScore = score;
    draft.loserScore = score - 1;
    expect(isMatchStepValid("score", draft)).toBe(false);
    draft.loserScore = score - 2;
    expect(isMatchStepValid("score", draft)).toBe(true);
    expect(isMatchStepValid("review", draft)).toBe(false);
  });
});
