import { useLeagueWorkspace } from '@/hooks/useLeagueWorkspace';
import { useLeagueGraphicData } from '@/hooks/useLeagueGraphicData';
import { useLeagueSeasons } from '@/hooks/useLeagueSeasons';
import { leagueErrorMessage } from '@/lib/leagues/data';
import { useState, useMemo } from "react";
import { Trophy } from "lucide-react";
import {
  computePlayerStandings, computeTeamStandings,
} from "@/lib/leagues/standings";
import { resolvePlayerName } from "@/lib/matchDisplay";
import { substitutePlayerIds } from '@/lib/leagues/playerIdentity';
import { StandingsTable } from "@/components/leagues/StandingsTable";
import { EmptyState, TabSkeleton, LeagueTabProps, SeasonSelect } from "./_shared";
import { WeeklyGraphicDialog } from "./WeeklyGraphicDialog";

export function StandingsTab({ league, dataVersion, onNavigate }: LeagueTabProps) {
  const isTeamMode =
    league.league_type === "doubles" || league.league_type === "team";
  const { seasons, seasonId, season, setSeasonId, loading: seasonsLoading, error: seasonsError, retry } = useLeagueSeasons(league.id, dataVersion);
  const { matches, teams, profilesById, substitutions, loading: rowsLoading, error: rowsError, reload } = useLeagueWorkspace(league.id, seasonId, dataVersion, ['matches', 'teams']);
  const loading = seasonsLoading || rowsLoading;
  const error = seasonsError ?? rowsError;
  const [graphicOpen, setGraphicOpen] = useState(false);
  const graphic = useLeagueGraphicData({ league, seasonId, dataVersion, matches, teams, profilesById, enabled: graphicOpen });
  const rows = useMemo(() => {
    if (isTeamMode) {
      return computeTeamStandings(matches, teams, { seasonId: seasonId || undefined });
    }
    return computePlayerStandings(matches, (id) => profilesById[id] ? resolvePlayerName(profilesById[id]) : "Player", {
      seasonId: seasonId || undefined,
    });
  }, [matches, teams, profilesById, seasonId, isTeamMode]);

  if (error) return <EmptyState title="Couldn't load this season" desc={leagueErrorMessage(error)} action={{ label: 'Try again', onClick: () => { void retry(); void reload(); } }} />;
  if (loading) return <TabSkeleton lines={4} />;

  if (seasons.length === 0) {
    return (
      <EmptyState
        icon={<Trophy className="w-5 h-5" />}
        title="Create a season first"
        desc="Standings are computed per season."
      />
    );
  }

  return (
    <div className="space-y-3">
      {onNavigate && league.league_type === "ladder" && (
        <button
          type="button"
          onClick={() => onNavigate("ladder")}
          className="-ml-1 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          ← Back to ladder
        </button>
      )}
      <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <SeasonSelect seasons={seasons} value={seasonId} onChange={setSeasonId} />
        <WeeklyGraphicDialog
          open={graphicOpen}
          onOpenChange={setGraphicOpen}
          leagueName={league.name}
          seasonName={season?.name ?? ""}
          entrantLabel={isTeamMode ? "teams" : "players"}
          periods={graphic.periods}
          loading={graphic.loading}
          error={graphic.error ? typeof graphic.error === "string" ? graphic.error : leagueErrorMessage(graphic.error) : null}
          retry={graphic.retry}
        />
      </div>

      <p className="text-xs text-muted-foreground">
        {isTeamMode
          ? "Team standings from confirmed scores. Sort: wins → head-to-head → point differential → win %."
          : "Individual standings from confirmed scores. Sort: wins → head-to-head (pairwise ties) → point differential → win %."}
      </p>

      <StandingsTable
        rows={rows}
        substituteIds={isTeamMode ? undefined : substitutePlayerIds(matches.filter(m => m.status === 'verified'), substitutions)}
        nameHeader={isTeamMode ? "Team" : "Player"}
        emptyMessage="No completed matches in this season yet."
      />
    </div>
  );
}
