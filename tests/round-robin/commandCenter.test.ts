import { draftCourtsReady } from '../../src/lib/roundRobin/scheduleDisplay';
import { describe, expect, it } from 'vitest';
import { nextScoringCourt, canScoreCommandMatch, commandRoundAction, commandSchedule, type CommandMatch } from '../../src/lib/roundRobin/commandCenter';

function match(overrides: Partial<CommandMatch> = {}): CommandMatch {
  return { id: 'match', a1_player_id: 'a', a2_guest_id: 'b', b1_player_id: 'c', b2_player_id: 'd', round_no: 2, court_no: 1, is_bye: false, team1_score: null, team2_score: null, team1: ['Alex', 'Sam'], team2: ['Casey', 'Drew'], ...overrides };
}

describe('organizer command center', () => {
  it("requires the saved draft courts to match the roster even when headcount stays the same", () => {
    const roster = ["a", "c", "d"].map(player_id => ({ player_id, guest_player_id: null as string | null }));
    const four = [...roster, { player_id: null, guest_player_id: "b" }];
    const rows = [match({round_no: 1}), match()];
    expect(draftCourtsReady(four, rows, 2)).toBe(true);
    expect(draftCourtsReady(roster, rows, 2)).toBe(false);
    expect(draftCourtsReady([...roster, { player_id: "new", guest_player_id: null }], rows, 2)).toBe(false);
    expect(draftCourtsReady(four, [...rows, match({court_no: 2})], 2)).toBe(false);
    expect(draftCourtsReady(four, rows, 3)).toBe(false);
    expect(draftCourtsReady(four, [match({round_no: 1, is_bye: true}), match()], 2)).toBe(false);
    expect(draftCourtsReady([...four, {player_id: "rest", guest_player_id: null}], [rows[0],
      match({ round_no: 1, is_bye: true, a1_player_id: "rest", b1_player_id: "rest", a2_guest_id: null, b2_player_id: null })], 1)).toBe(true);
  });
  it('only offers advancement or completion when saved rounds agree with event settings', () => {
    expect(commandRoundAction([1,2,3],2,3)).toBe('advance');
    expect(commandRoundAction([3,1,2],1,3)).toBe('advance');
    expect(commandRoundAction([1,2,4],1,3)).toBeNull();
    expect(commandRoundAction([1,2,3],3,3)).toBe('complete');
    expect(commandRoundAction([1,4,7],4,3)).toBeNull();
    expect(commandRoundAction([1,2],2,3)).toBeNull();
    expect(commandRoundAction([1,3],1,3)).toBeNull();
    expect(commandRoundAction([],1,1)).toBeNull();
    expect(commandRoundAction([1,2,3,4],3,3)).toBeNull();
  });
  it('browses only saved canonical rounds in order without mutating the schedule', () => {
    const rows = [match({ id: 'later', round_no: 5 }), match(), match({ id: 'old', round_no: 3, superseded_by_schedule_id: 'later' }), match({ id: 'void', round_no: 4, voided_at: 'now' })];
    const snapshot = JSON.stringify(rows);
    const navigation = commandSchedule(rows, 2);
    expect(navigation.rounds).toEqual([2, 5]);
    expect(navigation.nextRound).toBe(5);
    expect(navigation.matches.map(row => row.id)).toEqual(['later', 'match']);
    expect(JSON.stringify(rows)).toBe(snapshot);
  });

  it('has no invented next assignment after the final saved round', () => {
    expect(commandSchedule([match()], 2).nextRound).toBeNull();
    expect(commandSchedule([], 1)).toMatchObject({ rounds: [], nextRound: null, progress: { canClose: false } });
  });

  it('counts a zero score and abandoned matches as resolved, excluding byes and history', () => {
    const rows = [match({ team1_score: 11, team2_score: 0 }), match({ id: 'abandoned', abandoned: true }), match({ id: 'rest', is_bye: true }), match({ id: 'void', voided_at: 'now' })];
    expect(commandSchedule(rows, 2).progress).toEqual({ total: 2, resolved: 2, pending: 0, canClose: true });
  });

  it('wraps to the next scoreable court without selecting history or incomplete teams', () => {
    const courts = [match({ team1_score: 11, team2_score: 0 }), match({ b2_player_id: 'a' }), match(),
      match({ is_bye: true }), match({ a2_player_id: 'also-player' }), match(), match({ abandoned: true })];
    expect(nextScoringCourt(courts, 2)).toBe(2);
    expect(nextScoringCourt(courts, 2, 2)).toBe(5);
    expect(nextScoringCourt(courts, 2, 5)).toBe(2);
    expect(nextScoringCourt(courts, 1)).toBe(-1);
    expect(nextScoringCourt([match()], 2, 0)).toBe(-1);
  });

  it('only permits a new score on a live, current, unresolved court', () => {
    expect(canScoreCommandMatch(match(), 'live', 2, false)).toBe(true);
    for (const status of ['draft', 'completed', 'voided']) expect(canScoreCommandMatch(match(), status, 2, false)).toBe(false);
    expect(canScoreCommandMatch(match(), 'live', 1, false)).toBe(false);
    expect(canScoreCommandMatch(match(), 'live', 3, false)).toBe(false);
    expect(canScoreCommandMatch(match(), 'live', 2, true)).toBe(false);
    for (const overrides of [{ abandoned: true }, { is_bye: true }, { a2_guest_id: null }, { match_id: 'history' }, { voided_at: 'now' }, { superseded_by_schedule_id: 'new' }, { team1_score: 0 }, { team2_score: 11 }]) {
      expect(canScoreCommandMatch(match(overrides), 'live', 2, false)).toBe(false);
    }
  });
});
