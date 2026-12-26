import { useLeagueWorkspace } from '@/hooks/useLeagueWorkspace';
import { useLeagueGraphicData } from '@/hooks/useLeagueGraphicData';
import { useLeagueSeasons } from '@/hooks/useLeagueSeasons';
import { leagueErrorMessage } from '@/lib/leagues/data';
import { LeagueProgress, LeagueSessionPicker } from "@/components/leagues/LeagueSessionPicker";
import { useLeagueSessionFilter } from "@/hooks/useLeagueSessionFilter";
import { sessionProgress } from "@/lib/leagues/weeklyPlay";
import { visiblePlayerMatches } from "@/lib/leagues/playerAgenda";
import { useMemo, useState } from "react";
import { Trophy } from "lucide-react";
import { useLeagueStandings } from "@/hooks/useLeagueStandings";
import { StandingsSwitcher } from "@/components/leagues/StandingsSwitcher";
import { substitutePlayerIds } from '@/lib/leagues/playerIdentity';
import { StandingsTable } from "@/components/leagues/StandingsTable";
import { EmptyState, TabSkeleton, LeagueTabProps, SeasonSelect } from "./_shared";
import { WeeklyGraphicDialog } from "./WeeklyGraphicDialog";

export function StandingsTab({ league, dataVersion, onNavigate }: LeagueTabProps) {
  const { seasons, seasonId, season, setSeasonId, loading: seasonsLoading, error: seasonsError, retry } = useLeagueSeasons(league.id, dataVersion);
  const { matches: seasonMatches, sessions, teams, profilesById, substitutions, loading: rowsLoading, error: rowsError, reload } = useLeagueWorkspace(league.id, seasonId, dataVersion, ['matches', 'teams', 'sessions']);
  const loading = seasonsLoading || rowsLoading;
  const error = seasonsError ?? rowsError;
  const [graphicOpen, setGraphicOpen] = useState(false);
  const published = sessions.filter(s => s.status !== "draft");
  const { selected, select } = useLeagueSessionFilter(published);
  const matches = useMemo(() => selected
    ? seasonMatches.filter(m => m.session_id === selected.id)
    : visiblePlayerMatches(seasonMatches, sessions), [seasonMatches, sessions, selected]);
  const progress = sessionProgress(matches);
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
          className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          ← Back to ladder
        </button>
      )}
      <div className="grid min-w-0 gap-2 sm:grid-cols-2 xl:flex xl:items-center">
        <div className="min-w-0 flex-1"><SeasonSelect seasons={seasons} value={seasonId} onChange={setSeasonId} /></div>
        {published.length > 0 && <div className="min-w-0 flex-1">
          <LeagueSessionPicker sessions={published} selected={selected} onChange={select} allLabel="Entire season" />
        </div>}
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

      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1"><LeagueProgress progress={progress} /></div>
        {progress.review > 0 && onNavigate && (
          <button type="button" className="pulse-press min-h-11 text-sm font-semibold text-primary"
            onClick={() => onNavigate("matches", selected?.id, "needs_review")}>Review scores →</button>
        )}
      </div>
      <StandingsSwitcher {...board} />
      <StandingsTable
        rows={board.rows}
        substituteIds={isTeamMode ? undefined : substitutePlayerIds(board.matches.filter(m => m.status === 'verified'), substitutions)}
        nameHeader={isTeamMode ? "Team" : "Player"}
        emptyMessage={selected ? "No confirmed results for this session yet." : "No completed matches in this season yet."}
      />
      <details className="text-sm text-muted-foreground">
        <summary className="min-h-11 cursor-pointer py-3 font-semibold">How standings work</summary>
        {isTeamMode
          ? "Confirmed team results ranked by wins, head-to-head, point difference and win percentage."
          : "Confirmed player results ranked by wins, head-to-head for two-way ties, point difference and win percentage."}
      </details>
    </div>
  );
}
