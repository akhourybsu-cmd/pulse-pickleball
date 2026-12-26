import type { League, LeagueSeason } from "./types";
import type { ManageTab } from "@/components/admin/leagues/leagueManageTabs";

export interface SeasonProgress {
  members: number;
  teams: number;
  sessions: number;
  published: number;
  configured: boolean;
  started: boolean;
}

interface SetupStep {
  label: string;
  hint: string;
  tab: ManageTab;
  done: boolean;
}

export function seasonSetupSteps(
  league: Pick<League, "league_type" | "status">,
  season: Pick<LeagueSeason, "status">,
  progress: SeasonProgress,
): SetupStep[] {
  if (league.status === "archived" || season.status === "completed" || season.status === "archived") return [];
  const ladder = league.league_type === "ladder";
  const fixedTeams = league.league_type === "team";
  const ready = league.status === "active" && season.status === "active";
  const count = progress.members;
  const steps: SetupStep[] = [
    { label: "Activate the league", hint: "Set the league to Active in League settings.", tab: "overview", done: league.status === "active" },
    { label: "Activate this season", hint: "Open the season for registration and play.", tab: "seasons", done: season.status === "active" },
  ];

  if (ladder) {
    return [...steps,
      { label: "Fill the courts", hint: `${count} active players. Week 1 needs groups of four.`, tab: "members", done: progress.started || (count >= 4 && count % 4 === 0) },
      { label: "Set ladder rules", hint: "Choose courts, weeks, partner rotations and scoring permissions.", tab: "ladder", done: progress.configured },
      { label: "Start Week 1", hint: "Review the starting order, then generate the first games.", tab: "ladder", done: progress.started },
    ];
  }

  const sidesReady = progress.teams >= 2 || (count >= 2 && !fixedTeams);
  return [...steps,
    { label: "Add players", hint: "Invite players or add them to this season’s roster.", tab: "members", done: count >= 2 || progress.started },
    ...(fixedTeams ? [{ label: "Create teams", hint: "Create at least two teams and assign their rosters.", tab: "teams" as const, done: sidesReady || progress.started }] : []),
    { label: "Plan a session", hint: "Choose a date, court count and location.", tab: "sessions", done: progress.sessions > 0 },
    { label: "Schedule matches", hint: league.league_type === "doubles" ? "Pair individual players or select two named teams." : "Assign opponents and a court to each match.", tab: "matches", done: progress.started },
    { label: "Publish the schedule", hint: ready ? "Set a session to Published so players can see their games." : "Publish the session when the draw is ready.", tab: "sessions", done: progress.published > 0 },
  ];
}
