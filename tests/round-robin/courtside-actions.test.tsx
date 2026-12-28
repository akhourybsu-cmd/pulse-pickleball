import React, { useState } from "react";
import { create, act, type ReactTestRenderer } from "react-test-renderer";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect, vi } from "vitest";
import { ScoreAction } from "@/components/round-robin/ScoreAction";
import { PlayerEventBriefing } from "@/components/round-robin/PlayerEventBriefing";
import type { ScoreDraft } from "@/lib/roundRobin/scoreSubmission";

describe("courtside score entry", () => {
  it.each([11, 15, 21])("limits losing choices for a game to %i and leaves submission explicit", target => {
    const save = vi.fn();
    function Scorer() {
      const [score, set] = useState<ScoreDraft>({});
      return <ScoreAction draft={score} disabled={false} saving={false}
        onChange={(team, value) => set(previous => ({ ...previous, [team + "_score"]: value === "" ? undefined : Number(value) }))}
        onSave={() => save(score.team1_score, score.team2_score)} />;
    }
    let root!: ReactTestRenderer;
    act(() => { root = create(<Scorer />); });
    const buttons = () => root.root.findAllByType("button");
    const tap = (label: string) => act(() => {
      buttons().find(button => button.props["aria-label"] === label || button.children.includes(label))!.props.onClick();
    });
    try {
      expect(buttons().length).toBe(2);
      tap("Quick score");
      tap(`Team 2 wins with ${target}`);
      const choices = buttons().filter(b => String(b.props["aria-label"]).includes("scored"));
      expect(choices.length).toBe(target - 1);
      expect(choices.at(-1)!.props["aria-label"]).toBe(`Team 1 scored ${target - 2}`);
      tap("Team 1 scored 0");
      expect(save).not.toHaveBeenCalled();
      tap("Save score");
      expect(save).toHaveBeenCalledWith(0, target);
      tap("Team 1 wins with 11");
      expect(buttons().find(b => b.children.includes("Save score"))!.props.disabled).toBe(true);
      tap("Team 2 scored 9");
      tap("Save score");
      expect(save).toHaveBeenLastCalledWith(11, 9);
    } finally { act(() => root.unmount()); }
  });

  it("blocks a second submission during a write and permits custom extra points", () => {
    const render = (saving: boolean) => renderToStaticMarkup(
      <ScoreAction draft={{ team1_score: 17, team2_score: 15 }} disabled={false} saving={saving}
        onChange={() => {}} onSave={() => {}} />);
    expect(render(false)).not.toContain('disabled=""');
    expect(render(true).match(/disabled=""/g)).toHaveLength(2);
  });

  it("tells a late arrival when to play and keeps a departing player on their last court", () => {
    const props = { status: "live", round: 2, totalRounds: 6, onExplore: vi.fn() };
    const late = renderToStaticMarkup(<PlayerEventBriefing {...props} next={{ round: 4, court: 2 }} />);
    expect(late).toContain("You play in Round 4");
    expect(late).toContain("View round 4, court 2");
    const last = renderToStaticMarkup(<PlayerEventBriefing {...props} outOfRotation court={3} />);
    expect(last).toContain("Court 3");
    expect(last).toContain("Finish this game");
    const left = renderToStaticMarkup(<PlayerEventBriefing {...props} outOfRotation resting />);
    expect(left).toContain("No further games scheduled");
    expect(left).toContain("View standings");
    expect(left).not.toContain("Take a breather");
  });

  it("keeps waitlisted players off court and gives final-round instructions after scoring", () => {
    const props = { status: "live", round: 4, totalRounds: 4, onExplore: vi.fn(), court: 7 };
    const waiting = renderToStaticMarkup(<PlayerEventBriefing {...props} waitlisted />);
    expect(waiting).toContain("waitlist");
    expect(waiting).not.toContain("Court 7");
    const final = renderToStaticMarkup(<PlayerEventBriefing {...props} completedMatch score={[11, 0]} />);
    expect(final).toContain("Opponent score 0");
    expect(final).toContain("Score saved · Win");
    expect(final).toContain("View standings");
    expect(final).not.toContain("Up next");
    expect(final).not.toContain("start the next round");
  });

  it("shows the saved score from the viewer’s side and drops it when the game is voided", () => {
    const props = { status: "live", round: 1, totalRounds: 2, onExplore: vi.fn(), court: 2, completedMatch: true };
    const result = renderToStaticMarkup(<PlayerEventBriefing {...props} score={[0, 11]} />);
    expect(result).toContain("Score saved · Loss");
    expect(result).toContain("Your score 0");
    expect(result).toContain("Opponent score 11");
    const voided = renderToStaticMarkup(<PlayerEventBriefing {...props} resolvedLabel="Result voided" score={[0, 11]} />);
    expect(voided).not.toContain("Score saved");
    expect(voided).not.toContain("Your score");
  });

  it("only shows a personal record for scored games and never invents a first round", () => {
    const props = { status: "completed", round: 1, totalRounds: 3, onExplore: vi.fn() };
    const result = renderToStaticMarkup(<PlayerEventBriefing {...props} gamesPlayed={3} wins={1} pointsFor={21} pointsAgainst={28} />);
    expect(result).toContain("Your record · 3 games");
    expect(result).toContain("<dt>Losses</dt><dd>2</dd>");
    expect(result).toContain("<dt>Point diff</dt><dd>-7</dd>");
    expect(renderToStaticMarkup(<PlayerEventBriefing {...props} />)).not.toContain("Your record");
    const draft = renderToStaticMarkup(<PlayerEventBriefing {...props} status="draft" totalRounds={0} hasSchedule={false} />);
    expect(draft).toContain("Schedule pending");
    expect(draft).toContain("View players");
    expect(draft).not.toContain("Round 1 / 0");
  });
});
