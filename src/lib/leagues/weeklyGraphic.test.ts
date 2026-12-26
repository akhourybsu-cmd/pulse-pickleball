import { describe, expect, it } from 'vitest';
import { computeLeagueGraphicPeriods } from './weeklyGraphic';
import type { LeagueMatch, LeagueTeam } from './types';

const timestamp = '2026-12-07T12:00:00Z';
const date = '2026-12-07';

function match(id: string, overrides: Partial<LeagueMatch> = {}): LeagueMatch {
  return {
    id, league_id: 'league', season_id: 'season', session_id: null, court_number: null,
    scheduled_time: timestamp, team_a_id: 'blue', team_b_id: 'red',
    player_a_id: 'Alex', player_b_id: null, player_c_id: 'Brooke', player_d_id: null,
    linked_match_id: null, ladder_batch_group_id: null, status: 'verified',
    rating_status: 'not_connected', team_a_score: 11, team_b_score: 7, verified_by: [],
    score_submitted_by: null, score_submitted_at: null, dispute_reason: null,
    forfeit_winner_team_id: null, created_at: timestamp, updated_at: timestamp,
    ...overrides,
  };
}

const teams: LeagueTeam[] = ['blue', 'red', 'idle'].map(id => ({
  id, league_id: 'league', season_id: 'season', name: id.toUpperCase(), captain_user_id: null,
  status: 'active', created_at: timestamp, updated_at: timestamp,
}));

function periods(overrides: Partial<Parameters<typeof computeLeagueGraphicPeriods>[0]>) {
  return computeLeagueGraphicPeriods({
    league: { id: 'league', league_type: 'ladder' }, seasonId: 'season', matches: [], teams,
    sessions: [], weekByGroup: new Map(), nameOf: id => id, ...overrides,
  });
}

describe('weekly league graphic periods', () => {
  it('combines finalized individual results from all batches in each ladder week', () => {
    const actual = periods({
      matches: [
        match('batch-1', { ladder_batch_group_id: 'first-group', player_b_id: 'Substitute' }),
        match('batch-2', { ladder_batch_group_id: 'second-group', team_a_score: 5, team_b_score: 11 }),
        match('submitted', { ladder_batch_group_id: 'second-group', status: 'score_submitted' }),
        match('week-11', { session_id: 'week-11' }),
        match('dispute', { session_id: 'week-12', status: 'disputed' }),
        match('canceled', { session_id: 'week-12', status: 'canceled' }),
        match('other-season', { ladder_batch_group_id: 'first-group', season_id: 'previous' }),
        match('other-league', { ladder_batch_group_id: 'first-group', league_id: 'another' }),
      ],
      weekByGroup: new Map([['first-group', 2], ['second-group', 2]]),
      sessions: [
        { id: 'week-11', week_number: 11, name: 'Club Night', scheduled_date: date },
        { id: 'week-12', week_number: 12, name: 'Future night', scheduled_date: null },
      ],
    });

    expect(actual.map(period => period.label)).toEqual(['Week 11', 'Week 2']);
    expect(actual[1].standings).toHaveLength(3);
    expect(actual[1].standings.find(row => row.teamName === 'Alex')).toMatchObject({
      wins: 1, losses: 1, gamesPlayed: 2, pointsFor: 16, pointsAgainst: 18, pointDiff: -2, winPct: 0.5,
    });
    expect(actual[1].standings.find(row => row.teamName === 'Substitute')).toMatchObject({
      wins: 1, gamesPlayed: 1, pointsFor: 11,
    });
  });

  it('groups manual sessions by their local calendar days and keeps undated sessions selectable', () => {
    const actual = periods({
      league: { id: 'league', league_type: 'singles' },
      matches: [
        match('monday', { session_id: 'monday', scheduled_time: '2026-12-06T23:00:00Z' }),
        match('sunday', { session_id: 'sunday', scheduled_time: '2026-12-14T02:00:00Z' }),
        match('recorded-next-week', {
          scheduled_time: null, score_submitted_at: '2026-12-14T23:00:00Z', updated_at: '2026-12-22T12:00:00Z',
        }),
        match('legacy', { session_id: 'legacy', scheduled_time: null }),
        match('scheduled', { status: 'scheduled', scheduled_time: '2026-12-21T12:00:00Z' }),
      ],
      sessions: [
        { id: 'monday', name: 'Monday session', scheduled_date: date },
        { id: 'sunday', name: 'Sunday session', scheduled_date: '2026-12-13' },
        { id: 'legacy', name: 'Opening Night', scheduled_date: null },
      ],
    });

    expect(actual.map(period => [period.id, period.label])).toEqual([
      ['calendar:2026-12-14', 'Week of Dec 14, 2026'],
      ['calendar:2026-12-07', 'Week of Dec 7, 2026'],
      ['session:legacy', 'Opening Night'],
    ]);
    expect(actual[1].standings[0]).toMatchObject({ gamesPlayed: 2, wins: 2, pointsFor: 22 });
  });

  it.each(['team', 'doubles'] as const)('keeps mixed %s results on the selected board exactly once', type => {
    const league = { id: 'league', league_type: type };
    const rotation = match('rotating', { team_a_id: null, team_b_id: null, player_b_id: 'Chris', player_d_id: 'Drew', team_b_score: 0 });
    const matches = [match('teams'), rotation];
    const players = periods({ league, matches, mode: 'players' })[0].standings;
    expect(players).toHaveLength(4);
    expect(players.find(row => row.teamName === 'Alex')).toMatchObject({ gamesPlayed: 1, wins: 1, pointsAgainst: 0 });
    expect(periods({ league, matches, mode: 'teams' })[0].standings).toMatchObject([
      { teamName: 'BLUE', gamesPlayed: 1, pointsAgainst: 7 }, { teamName: 'RED', gamesPlayed: 1 },
    ]);
    expect(periods({ league, matches: [rotation] })[0].standings).toEqual(players);
  });

  it('uses team identities and excludes unplayed teams, with zero points for a valid forfeit', () => {
    const actual = periods({
      league: { id: 'league', league_type: 'doubles' },
      matches: [
        match('verified'),
        match('forfeit', { status: 'forfeit', forfeit_winner_team_id: 'red', team_a_score: null, team_b_score: null }),
        match('invalid', { status: 'forfeit', forfeit_winner_team_id: 'idle' }),
        match('tie', { team_a_score: 11, team_b_score: 11 }),
      ],
    });

    expect(actual[0].standings).toMatchObject([
      { teamName: 'BLUE', wins: 1, losses: 1, pointsFor: 11, pointsAgainst: 7, gamesPlayed: 2 },
      { teamName: 'RED', wins: 1, losses: 1, pointsFor: 7, pointsAgainst: 11, gamesPlayed: 2, forfeitWins: 1 },
    ]);
  });
});
