import { useMemo, useState } from "react";
import { leaguePlayerName } from "@/lib/leagues/playerIdentity";
import { computePlayerStandings, computeTeamStandings, standingsBoards, type StandingsMode } from "@/lib/leagues/standings";
import type { LeagueProfile } from "@/lib/leagues/data";
import type { LeagueMatch, LeagueTeam, LeagueType } from "@/lib/leagues/types";

export function useLeagueStandings(
  type: LeagueType | undefined, seasonId: string, matches: LeagueMatch[],
  teams: LeagueTeam[], profiles: Record<string, LeagueProfile>, preferPlayers = false,
) {
  const [choice, setChoice] = useState<{ seasonId: string; mode: StandingsMode } | null>(null);
  const boards = useMemo(() => standingsBoards(type, matches, seasonId), [type, matches, seasonId]);
  const mode = boards.mixed && choice?.seasonId === seasonId ? choice.mode
    : boards.mixed && preferPlayers ? "players" : boards.primary;
  const rows = useMemo(() => mode === "teams"
    ? computeTeamStandings(boards.teams, teams, { seasonId })
    : computePlayerStandings(boards.players, id => leaguePlayerName(profiles[id]), { seasonId }),
  [boards, mode, profiles, seasonId, teams]);
  return {
    rows, mode, mixed: boards.mixed, matches: boards[mode],
    onChange: (next: StandingsMode) => setChoice({ seasonId, mode: next }),
  };
}
