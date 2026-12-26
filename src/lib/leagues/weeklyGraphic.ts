import { format, isValid, parseISO, startOfWeek } from 'date-fns';
import { computePlayerStandings, computeTeamStandings, standingsBoards, type StandingsMode, type StandingRow } from './standings';
import type { League, LeagueMatch, LeagueSession, LeagueTeam } from './types';

export interface LeagueGraphicPeriod {
  id: string;
  label: string;
  standings: StandingRow[];
}

export type LeagueGraphicSession = Pick<LeagueSession, 'id' | 'name' | 'scheduled_date'> & {
  week_number?: number | null;
};

interface PeriodKey {
  id: string;
  label: string;
  order: number;
  date: number;
}

function gameDay(value: string | null | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}(?:$|[T ])/.test(value)) return null;
  const day = parseISO(value.slice(0, 10));
  return isValid(day) ? day : null;
}

function matchPeriod(match: LeagueMatch, session: LeagueGraphicSession | undefined, weekNumber?: number | null): PeriodKey {
  if (weekNumber && weekNumber > 0) {
    return { id: `ladder:${weekNumber}`, label: `Week ${weekNumber}`, order: 3, date: weekNumber };
  }

  const matchDay = gameDay(match.scheduled_time);
  const day = gameDay(session?.scheduled_date) ?? matchDay;
  if (session && !day) {
    return { id: `session:${session.id}`, label: session.name.trim() || 'Undated session', order: 1, date: 0 };
  }

  // Flex results without a scheduled match use the recorded date. A later
  // verification must never move a match to the week it was reviewed.
  const recorded = day ?? gameDay(match.score_submitted_at) ?? gameDay(match.created_at);
  if (recorded) {
    const monday = startOfWeek(recorded, { weekStartsOn: 1 });
    return {
      id: `calendar:${format(monday, 'yyyy-MM-dd')}`,
      label: `Week of ${format(monday, 'MMM d, yyyy')}`,
      order: 2,
      date: monday.getTime(),
    };
  }

  return { id: 'unscheduled', label: 'Unscheduled results', order: 0, date: 0 };
}

export function computeLeagueGraphicPeriods({ league, seasonId, matches, teams, sessions, weekByGroup, nameOf, mode }: {
  mode?: StandingsMode;
  league: Pick<League, 'id' | 'league_type'>;
  seasonId: string;
  matches: LeagueMatch[];
  teams: LeagueTeam[];
  sessions: LeagueGraphicSession[];
  weekByGroup: ReadonlyMap<string, number>;
  nameOf: (id: string) => string;
}): LeagueGraphicPeriod[] {
  const boards = standingsBoards(league.league_type, matches.filter(m => m.league_id === league.id), seasonId);
  const teamMode = (mode ?? boards.primary) === "teams";
  const ladder = league.league_type === 'ladder';
  const sessionsById = new Map(sessions.map(session => [session.id, session]));
  const periods = new Map<string, PeriodKey & { matches: LeagueMatch[] }>();

  for (const match of teamMode ? boards.teams : boards.players) {
    if (match.status !== 'verified' && !(teamMode && match.status === 'forfeit')) continue;

    const session = match.session_id ? sessionsById.get(match.session_id) : undefined;
    const batchWeek = match.ladder_batch_group_id ? weekByGroup.get(match.ladder_batch_group_id) : undefined;
    const weekNumber = ladder ? batchWeek ?? session?.week_number : undefined;
    const key = matchPeriod(match, session, weekNumber);
    const period = periods.get(key.id);
    if (period) period.matches.push(match);
    else periods.set(key.id, { ...key, matches: [match] });
  }

  return [...periods.values()]
    .sort((a, b) => b.order - a.order || b.date - a.date || a.label.localeCompare(b.label))
    .map(period => ({
      id: period.id,
      label: period.label,
      standings: teamMode
        ? computeTeamStandings(period.matches, teams, { seasonId })
        : computePlayerStandings(period.matches, nameOf, { seasonId }),
    }))
    .filter(period => period.standings.length > 0);
}
