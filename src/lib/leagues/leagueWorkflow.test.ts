import { describe, expect, it } from "vitest";
import { matchQueue, matchesFilter } from "./matchQueue";
import { validateMatchInputs } from "./operations";
import { playerAgenda, visiblePlayerMatches } from "./playerAgenda";
import { seasonSetupSteps } from "./seasonSetup";
import { matchScheduleConflict, nextWeek, scoringOpensAt, sessionOrder, sessionProgress } from "./weeklyPlay";
import { computePlayerStandings, standingsBoards } from "./standings";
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

describe("weekly play", () => {
  it("defaults to the next open date and keeps recent history in reverse order", () => {
    const old = session("old", "2026-09-15");
    const draft = session("tomorrow", "2026-10-02", { status: "draft", start_time: "10:00" });
    const closed = session("closed", "2026-10-02", { status: "completed" });
    const undated = session("undated", null);
    const calendar = [closed, old, second, first, undated, draft, past];
    expect(sessionOrder(calendar, now)).toEqual([draft, first, second, undated, past, old, closed]);
    expect(calendar[0]).toBe(closed);
  });

  it("carries fields across a calendar week without copying a published draw or identifiers", () => {
    const source = session("night", "2026-03-04", { name: "Thursday · Week #9", location: "Park" });
    expect(nextWeek(source)).toEqual({
      name: "Thursday · Week 10", status: "draft", scheduled_date: "2026-03-11",
      court_count: 2, start_time: "12:00", end_time: "14:00", location: "Park",
    });
    expect(nextWeek(session("Holiday", "2026-12-28"))).toMatchObject({ name: "Holiday", scheduled_date: "2027-01-04" });
  });

  it("opens player scoring at the exact game time or the session fallback, leaving reviews available", () => {
    const game = match("one", first.id);
    expect(scoringOpensAt(game, first)).toBe(Date.parse("2026-10-02T12:00:00Z"));
    const timed = { ...game, scheduled_time: "2026-10-02T14:30:00-04:00" };
    expect(scoringOpensAt(timed, first)).toBe(Date.parse("2026-10-02T18:30:00Z"));
    expect(scoringOpensAt({ ...timed, status: "score_submitted" }, first)).toBeNull();
    expect(scoringOpensAt(game)).toBeNull();
  });

  it("only counts playable matches and separates pending reviews from confirmed results", () => {
    const games = (["verified", "forfeit", "score_submitted", "disputed", "scheduled", "in_progress", "canceled"] as const)
      .map(status => match(status, first.id, { status }));
    expect(sessionProgress(games)).toEqual({ total: 6, review: 2, scheduled: 2, confirmed: 2 });
    expect(sessionProgress([games[6]]).total).toBe(0);
  });

  it("catches same-time courts, teams and individual players, allowing untimed rounds and score-only edits", () => {
    const slot = match("new", first.id, { scheduled_time: "2026-10-02T13:00:00Z", team_a_id: "A", team_b_id: "B" });
    const busy = match("busy", first.id, { scheduled_time: "2026-10-02T09:00:00-04:00", team_a_id: "B" });
    expect(matchScheduleConflict(slot, [busy])).toContain("Court 1");
    expect(matchScheduleConflict({ ...slot, court_number: 2 }, [busy])).toContain("team");
    expect(matchScheduleConflict({ ...slot, session_id: second.id, team_b_id: "C" }, [busy])).toContain("player");
    expect(matchScheduleConflict({ ...slot, scheduled_time: null }, [busy])).toBeNull();
    expect(matchScheduleConflict(slot, [{ ...busy, status: "canceled" }])).toBeNull();
    expect(matchScheduleConflict({ ...slot, status: "verified" }, [slot, busy], slot)).toBeNull();
    expect(matchScheduleConflict(slot, [busy], { ...slot, court_number: 2 })).toContain("Court 1");
  });

  it("allows correcting existing unscheduled results without bypassing new match and season checks", () => {
    const input = { seasonId: "winter", court: "", players: ["a", null, "b", null], teamA: null, teamB: null,
      scoreA: "13", scoreB: "11", status: "verified" as const };
    expect(validateMatchInputs(input)).toContain("session");
    expect(validateMatchInputs({ ...input, keepUnscheduled: true })).toBeNull();
    expect(validateMatchInputs({ ...input, session: first, seasonId: "summer" })).toContain("session");
  });

  it("updates week and season once after review while a scored draft stays hidden", () => {
    const calendar = [first, second, session("draft", null, { status: "draft" })];
    const score = { team_a_score: 11, team_b_score: 7, status: "verified" as const };
    const games = [match("w1", first.id, score), match("w2", second.id, { ...score, status: "disputed" }),
      match("private", "draft", score)];
    const record = (id?: string) => computePlayerStandings(
      visiblePlayerMatches(games, calendar).filter(m => !id || m.session_id === id),
      player => player, { seasonId: "winter" },
    ).find(row => row.teamId === "me");
    expect(record()).toMatchObject({ wins: 1, losses: 0 });
    expect(record(second.id)).toBeUndefined();
    games[1] = { ...games[1], status: "verified", team_a_score: 12, team_b_score: 21 };
    expect(record(second.id)).toMatchObject({ wins: 0, losses: 1 });
    expect(record()).toMatchObject({ wins: 1, losses: 1, gamesPlayed: 2 });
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
