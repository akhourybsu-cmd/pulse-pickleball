import { useLeagueWorkspace } from '@/hooks/useLeagueWorkspace';
import { useLeagueGraphicData } from '@/hooks/useLeagueGraphicData';
import { useLeagueSeasons } from '@/hooks/useLeagueSeasons';
import { leagueErrorMessage } from '@/lib/leagues/data';
import { useState } from "react";
import { Trophy } from "lucide-react";
import { useLeagueStandings } from "@/hooks/useLeagueStandings";
import { StandingsSwitcher } from "@/components/leagues/StandingsSwitcher";
import { substitutePlayerIds } from '@/lib/leagues/playerIdentity';
import { StandingsTable } from "@/components/leagues/StandingsTable";
import { EmptyState, TabSkeleton, LeagueTabProps, SeasonSelect } from "./_shared";
import { WeeklyGraphicDialog } from "./WeeklyGraphicDialog";

export function StandingsTab({ league, dataVersion, onNavigate }: LeagueTabProps) {
  const { seasons, seasonId, season, setSeasonId, loading: seasonsLoading, error: seasonsError, retry } = useLeagueSeasons(league.id, dataVersion);
  const { matches, teams, profilesById, substitutions, loading: rowsLoading, error: rowsError, reload } = useLeagueWorkspace(league.id, seasonId, dataVersion, ['matches', 'teams']);
  const loading = seasonsLoading || rowsLoading;
  const error = seasonsError ?? rowsError;
  const [graphicOpen, setGraphicOpen] = useState(false);
  const board = useLeagueStandings(league.league_type, seasonId, matches, teams, profilesById);
  const isTeamMode = board.mode === "teams";
  const graphic = useLeagueGraphicData({ league, seasonId, dataVersion, matches, teams, profilesById, mode: board.mode, enabled: graphicOpen });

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

      <StandingsSwitcher {...board} />
      <p className="text-sm text-muted-foreground">
        {isTeamMode
          ? "Confirmed team results ranked by wins, head-to-head, point difference and win percentage."
          : "Confirmed player results ranked by wins, head-to-head for two-way ties, point difference and win percentage."}
      </p>

      <StandingsTable
        rows={board.rows}
        substituteIds={isTeamMode ? undefined : substitutePlayerIds(board.matches.filter(m => m.status === 'verified'), substitutions)}
        nameHeader={isTeamMode ? "Team" : "Player"}
        emptyMessage="No completed matches in this season yet."
      />
    </div>
  );
}
