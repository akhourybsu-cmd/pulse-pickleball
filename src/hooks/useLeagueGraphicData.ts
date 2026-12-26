import type { StandingsMode } from '@/lib/leagues/standings';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuthState } from '@/hooks/useAuthState';
import { leagueRows, leagueRowsByIds, type LeagueProfile } from '@/lib/leagues/data';
import { computeLeagueGraphicPeriods, type LeagueGraphicSession } from '@/lib/leagues/weeklyGraphic';
import type { League, LeagueMatch, LeagueTeam } from '@/lib/leagues/types';
import { leaguePlayerName } from '@/lib/leagues/playerIdentity';

export function useLeagueGraphicData({ league, seasonId, dataVersion, matches, teams, profilesById, enabled, mode }: {
  mode: StandingsMode;
  league: Pick<League, 'id' | 'league_type'>;
  seasonId: string;
  dataVersion: number;
  matches: LeagueMatch[];
  teams: LeagueTeam[];
  profilesById: Record<string, LeagueProfile>;
  enabled: boolean;
}) {
  const { user } = useAuthState();
  const groupIds = useMemo(() => {
    if (!enabled || league.league_type !== 'ladder') return [];
    const ids = matches.flatMap(match =>
      match.league_id === league.id && match.season_id === seasonId &&
      match.status === 'verified' && match.ladder_batch_group_id ? [match.ladder_batch_group_id] : [],
    );
    return [...new Set(ids)].sort();
  }, [enabled, league.id, league.league_type, matches, seasonId]);
  const active = enabled && !!user && !!seasonId;
  const query = useQuery({
    queryKey: ['league-graphic-periods', user?.id, league.id, seasonId, dataVersion, groupIds],
    enabled: active,
    staleTime: 30_000,
    queryFn: async ({ signal }) => {
      const scope = { league_id: league.id, season_id: seasonId };
      const [sessions, batches, groups] = await Promise.all([
        leagueRows<LeagueGraphicSession>('league_sessions', scope, signal),
        groupIds.length ? leagueRows<{ id: string; week_number: number }>('ladder_batches', scope, signal) : [],
        leagueRowsByIds<{ id: string; batch_id: string }>('ladder_batch_groups', groupIds, signal),
      ]);
      const weekByBatch = new Map<string, number>(batches.map(batch => [batch.id, batch.week_number] as const));
      const weekByGroup = new Map<string, number>();
      for (const group of groups) {
        const week = weekByBatch.get(group.batch_id);
        if (week != null) weekByGroup.set(group.id, week);
      }
      return { sessions, weekByGroup };
    },
  });
  const periods = useMemo(() => {
    if (!active || !query.data) return [];
    return computeLeagueGraphicPeriods({
      league, seasonId, matches, teams, mode,
      sessions: query.data.sessions,
      weekByGroup: query.data.weekByGroup,
      nameOf: (id) => leaguePlayerName(profilesById[id]),
    });
  }, [active, league, matches, mode, profilesById, query.data, seasonId, teams]);

  return { periods, loading: active && query.isPending, error: active ? query.error : null, retry: query.refetch };
}
