import { describe, expect, it } from "vitest";
import { matchQueue, matchesFilter } from "./matchQueue";
import { validateMatchInputs } from "./operations";
import { playerAgenda, visiblePlayerMatches } from "./playerAgenda";
import { seasonSetupSteps } from "./seasonSetup";
import { standingsBoards } from "./standings";
import type { LeagueMatch, LeagueSession } from "./types";

const session = (id: string, scheduled_date: string | null, values: Partial<LeagueSession> = {}): LeagueSession => ({
  id, name: id, league_id: "league", season_id: "winter", status: "published",
  scheduled_date, start_time: "12:00", end_time: "14:00", court_count: 2,
  location: null, created_at: "", updated_at: "", ...values,
});
const match = (id: string, session_id: string | null, override: Partial<LeagueMatch> = {}): LeagueMatch => ({
  id, session_id, league_id: "league", season_id: "winter", court_number: 1,
  status: "scheduled", scheduled_time: null, player_a_id: "me", player_b_id: null,
  player_c_id: "opponent", player_d_id: null, team_a_id: null, team_b_id: null, team_a_score: null, team_b_score: null,
  dispute_reason: null, score_submitted_at: null, score_submitted_by: null, verified_by: [],
  rating_status: "not_connected", linked_match_id: null, ladder_batch_group_id: null,
  forfeit_winner_team_id: null, created_at: "", updated_at: "", ...override,
});
const first = session("z", "2026-10-02");
const second = session("a", "2026-10-03");
const past = session("past", "2026-10-01");
const now = new Date(2026, 9, 1, 17);

describe("season setup", () => {
  const progress = { members: 3, teams: 0, sessions: 1, published: 0, started: false, configured: false };
  const active = { status: "active" } as const;
  it("distinguishes groups of four, fixed teams and rotating partner schedules", () => {
    const ladder = { ...active, league_type: "ladder" } as const;
    const firstTask = (members: number) => seasonSetupSteps(ladder, active, { ...progress, members }).find(s => !s.done);
    expect(firstTask(3)?.tab).toBe("members");
    expect(firstTask(4)?.tab).toBe("ladder");
    expect(firstTask(6)?.tab).toBe("members");
    expect(seasonSetupSteps({ ...active, league_type: "team" }, active, progress).find(s => !s.done)?.tab).toBe("teams");
    expect(seasonSetupSteps({ ...active, league_type: "doubles" }, active, progress).find(s => !s.done)?.tab).toBe("matches");
    expect(seasonSetupSteps(ladder, { status: "completed" }, progress)).toEqual([]);
  });

  it("keeps activation and publication distinct from assigning games", () => {
    const league = { ...active, league_type: "flex" } as const;
    const ready = { ...progress, started: true };
    expect(seasonSetupSteps(league, { status: "draft" }, ready).find(s => !s.done)?.tab).toBe("seasons");
    expect(seasonSetupSteps(league, active, ready).find(s => !s.done)?.tab).toBe("sessions");
    expect(seasonSetupSteps(league, active, { ...ready, published: 1 }).every(s => s.done)).toBe(true);
  });
});

describe("custom match organization", () => {
  it("preserves filtered session and court order for Save & next", () => {
    const games = [match("next", second.id, { status: "disputed" }), match("open", first.id),
      match("court2", first.id, { status: "score_submitted", court_number: 2 }),
      match("court1", first.id, { status: "disputed" })];
    const queue = matchQueue(games.filter(m => matchesFilter(m, "needs_review")), [second, first]);
    const collapsed = matchQueue(games, [second, first], { ["session:" + first.id]: true });
    expect(collapsed.ordered).toEqual([games[0]]);
    expect(collapsed.dayKeys).toHaveLength(2);
    expect(queue.ordered.map(m => m.id)).toEqual(["court1", "court2", "next"]);
    expect(games.filter(m => matchesFilter(m, "score_submitted"))).toEqual([games[2]]);
    expect(queue.ordered.filter(m => matchesFilter(m, "disputed"))).toEqual([games[3], games[0]]);
  });

  it("requires both named teams or neither and keeps rotated results out of team rankings", () => {
    const input = { seasonId: "winter", session: first, court: "2", players: ["a", "b", "c", "d"],
      teamA: "A", teamB: null, status: "verified" as const, scoreA: "11", scoreB: "0" };
    expect(validateMatchInputs(input)).toContain("two teams");
    expect(validateMatchInputs({ ...input, teamA: null })).toBeNull();
    expect(validateMatchInputs({ ...input, teamB: "B" })).toBeNull();
    const rotation = match("r", first.id, { status: "verified" });
    const teams = match("t", second.id, { team_a_id: "A", team_b_id: "B" });
    const games = [rotation, { ...teams, season_id: "fall" }, { ...teams, status: "canceled" as const }];
    expect(standingsBoards("doubles", games, "winter")).toMatchObject({ primary: "players", mixed: false, teams: [] });
    expect(standingsBoards("team", [...games, teams], "winter")).toMatchObject({
      primary: "players", mixed: true, teams: [teams], players: [rotation],
    });
  });
});

describe("player game day", () => {
  it("prioritizes personal play, sorts by session time, and hides unpublished draws even in manager preview", () => {
    const calendar = [past, second, session("draft", "2026-10-01", { status: "draft" }), first];
    const games = [match("later", second.id, { court_number: 2 }), match("live", past.id, { status: "in_progress" }),
      match("undated", null), match("hidden", "draft"), match("missing", "unknown"),
      match("earlier", second.id, { scheduled_time: "2026-10-03T07:30:00" })];
    const visible = visiblePlayerMatches(games, calendar);
    expect(visible).toHaveLength(4);
    const agenda = playerAgenda(visible, calendar, "me", true, false, now);
    expect(agenda.nextSession).toBe(second);
    expect(agenda.visibleSessions).toEqual([first, second, past]);
    expect(agenda.upcoming.map(m => m.id)).toEqual(["live", "earlier", "later", "undated"]);
    expect(agenda.assignments.get(second.id)?.map(m => m.id)).toEqual(["earlier", "later"]);
  });

  it("shows only actionable confirmations, keeps overdue games, and closes finished play", () => {
    const sent = match("sent", past.id, { status: "score_submitted", score_submitted_by: "me" });
    const received = { ...sent, id: "received", score_submitted_by: "opponent" };
    const confirmed = { ...received, id: "confirmed", verified_by: ["me"] };
    const games = [received, sent, confirmed, match("closed", "done"), match("canceled", "x")];
    const calendar = [past, { ...first, id: "done", status: "completed" as const }, { ...second, id: "x", status: "canceled" as const }];
    const agenda = playerAgenda(games, calendar, "me", true, false, now);
    expect(agenda.confirmations).toEqual([received]);
    expect(agenda.past.map(m => m.id)).toEqual(["canceled", "closed"]);
    expect(agenda.upcoming).toHaveLength(2);
    expect(agenda.nextSession).toBeUndefined();
    expect(playerAgenda(games, calendar, "me", false, false, now).confirmations).toEqual([]);
    expect(playerAgenda(games, calendar, "me", false, true, now).past).toHaveLength(5);
  });
});
