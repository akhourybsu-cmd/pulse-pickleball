import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { createScoringDatabase } from "./fixtures/scoring-database";
import { installControlSchema } from "./fixtures/control-schema";
import { buildPlayerEventSnapshot, type HydratedEventPlayer, type HydratedEventMatch } from "@/lib/roundRobin/playerEventSnapshot";
import { playerRoundFocus } from "@/lib/roundRobin/playerRoundFocus";
import { describeActivity, type EventActivity } from "@/lib/roundRobin/activity";
import { scoreSubmission } from "@/lib/roundRobin/scoreSubmission";

// Exercise the actual Edge entry point, scheduler, PostgreSQL procedures,
// history triggers and player projection. Only the network and identity
// provider are substituted. This suite never connects to a hosted project.
const edge = vi.hoisted(() => ({
  serve: vi.fn(), client: vi.fn(),
}));
vi.mock("https://deno.land/std@0.168.0/http/server.ts", () => ({ serve: edge.serve }));
vi.mock("https://esm.sh/@supabase/supabase-js@2", () => ({ createClient: edge.client }));
vi.mock("../../supabase/functions/_shared/mfa.ts", () => ({ requireCallerMfa: async () => null }));

const id = (i: number) => `50000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
const eventId = id(1), host = id(2);
const people = Array.from({ length: 12 }, (_, i) => id(i + 100));
const seats = people.map(person => "p:" + person);
let db: PGlite;
let run: (req: Request) => Promise<Response>;
let failPlan = false;
let actor = host;
type Court = HydratedEventMatch & { match_id: string | null };
type Event = { status: string; schedule_version: number; current_round: number; num_rounds: number; games_per_player: number; equal_games: boolean };

async function snapshot() {
  const event = (await db.query<Event>("SELECT * FROM round_robin_events")).rows[0];
  const players = (await db.query<HydratedEventPlayer>("SELECT * FROM round_robin_players ORDER BY id")).rows;
  const courts = (await db.query<Court>("SELECT * FROM round_robin_schedule ORDER BY round_no,court_no")).rows;
  return { event, courts, ...buildPlayerEventSnapshot(players, courts) };
}

function from(table: string) {
  if (!["round_robin_events", "round_robin_players", "round_robin_schedule", "profiles", "guest_players"].includes(table)) {
    throw new Error("Unexpected table " + table);
  }
  const read = async () => (await db.query("SELECT * FROM " + table)).rows;
  return {
    select() { return this; }, order() { return this; },
    eq(column: string, value: string) {
      expect(value).toBe(eventId);
      expect(column).toBe(table === "round_robin_events" ? "id" : "event_id");
      return this;
    },
    async single() { return { data: (await read())[0] }; },
    async in(column: string, ids: string[]) { return { data: (await read()).filter(row => ids.includes(row[column] as string)) }; },
    async range(start: number, end: number) { return { data: (await read()).slice(start, end + 1) }; },
    then(resolve: (value: unknown) => void, reject: (error: unknown) => void) {
      return read().then(data => resolve({ data }), reject);
    },
  };
}

async function rpc(name: string, args: Record<string, unknown>) {
  if (name === "can_manage_round_robin") {
    const result = await db.query("SELECT can_manage_round_robin($1,$2) AS allowed", [args.p_event, args.p_user]);
    return { data: result.rows[0].allowed };
  }
  if (!["rr_apply_roster_selection", "rr_apply_roster_adjustment", "rr_apply_schedule_rebuild"].includes(name)) {
    throw new Error("Unexpected procedure " + name);
  }
  if (failPlan && args.p_schedule) args.p_schedule = [];
  const params = Object.keys(args).map((key, i) => {
    if (!/^p_[a-z_]+$/.test(key)) throw new Error("Unexpected argument");
    return key + " => $" + (i + 1);
  });
  const values = Object.values(args).map(v => v && typeof v === "object" ? JSON.stringify(v) : v);
  try {
    const result = await db.query("SELECT " + name + "(" + params.join(",") + ") AS result", values);
    return { data: result.rows[0].result };
  } catch (error) {
    // Match PostgREST's error channel, including the database error code.
    return { data: null, error };
  }
}

beforeAll(async () => {
  db = await createScoringDatabase();
  await installControlSchema(db);
  await db.exec(readFileSync("supabase/migrations/20261229120000_round_robin_roster_selection.sql", "utf8"));
  vi.stubGlobal("Deno", { env: { get: () => "fixture" } });
  edge.client.mockReturnValue({ from, rpc, auth: { getUser: async () => ({ data: { user: { id: actor } } }) } });
  await import("../../supabase/functions/generate-round-robin-schedule/index.ts");
  run = edge.serve.mock.calls[0][0];
}, 30_000);

afterAll(async () => { vi.unstubAllGlobals(); await db?.close(); });
beforeEach(async () => {
  failPlan = false;
  actor = host;
  await db.exec("TRUNCATE round_robin_events,round_robin_players,round_robin_schedule,round_robin_audit,rr_schedule_mutation_requests,profiles,guest_players,matches,match_participants,match_approvals CASCADE");
  await db.query("SELECT set_config('test.uid',$1,false)", [host]);
  await db.query("INSERT INTO round_robin_events(id,organizer_id,status,num_courts,games_per_player,max_players,equal_games,rating_eligible) VALUES($1,$2,'draft',2,3,12,true,true)", [eventId, host]);
  for (const person of people) await db.query("INSERT INTO profiles(id) VALUES($1)", [person]);
});

async function change(params: Record<string, unknown>, status = 200) {
  const { event } = await snapshot();
  const res = await run(new Request("http://localhost/schedule", {
    method: "POST", headers: { Authorization: "Bearer fixture" },
    body: JSON.stringify({ event_id: eventId, expected_version: event.schedule_version, num_courts: 2,
      games_per_player: event.games_per_player, equal_games: event.equal_games, ...params }),
  }));
  const body = await res.json();
  expect(res.status, JSON.stringify(body)).toBe(status);
  return body;
}
async function start() {
  await change({ draft_roster_only: true, roster_additions: seats.slice(0, 8) });
  await change({});
  const { event } = await snapshot();
  await db.query("SELECT rr_start_event($1,$2)", [eventId, event.schedule_version]);
}
async function score(court: Court, version: number, a: number, b: number) {
  const params = scoreSubmission(court, version, a, b);
  return (await db.query("SELECT rr_save_match_score($1,$2,$3,$4,$5,$6,$7) AS id", Object.values(params))).rows[0].id;
}

it("edits a draft below four players, reactivates a returning player and never generates courts implicitly", async () => {
  await change({ draft_roster_only: true, roster_additions: seats.slice(0, 4) });
  const before = await snapshot();
  await change({ draft_roster_only: true, roster_change: { outgoingSeatId: seats[0] } });
  expect((await snapshot()).players.filter(p => p.active)).toHaveLength(3);
  await change({ draft_roster_only: true, roster_change: { outgoingSeatId: seats[1], incomingSeatId: seats[0] } });
  const after = await snapshot();
  expect(after.byId.get(people[0])).toMatchObject({ id: before.byId.get(people[0])!.id, active: true });
  expect(after.byId.get(people[1])!.active).toBe(false);
  expect(after.courts).toHaveLength(0);
});

it("leaves both views unchanged on denied, stale, impossible or failed additions", async () => {
  await start();
  const before = await snapshot();
  const add = { roster_additions: [seats[8]] };
  actor = people[0];
  await change(add, 403);
  actor = host;
  await change({ ...add, expected_version: 0 }, 409);
  await change({ ...add, draft_roster_only: true }, 409);
  await change({ roster_additions: [seats[8], seats[8]] }, 422);
  failPlan = true;
  const failure = await change({ ...add, allow_balanced: true }, 422);
  expect(failure.code).toBe("RR_INVALID_PLAN");
  expect(await snapshot()).toEqual(before);
  expect((await db.query("SELECT * FROM round_robin_audit WHERE change_type='player_add'")).rows).toHaveLength(1);
});

it("admits a host’s saved guest and rolls back the whole batch when a guest is unavailable", async () => {
  const guest = id(300);
  await db.query("INSERT INTO guest_players(id,created_by) VALUES($1,$2)", [guest, people[11]]);
  const add = { draft_roster_only: true, roster_additions: [seats[0], "g:" + guest] };
  await change(add, 403);
  expect((await snapshot()).players).toHaveLength(0);
  await db.query("UPDATE guest_players SET created_by=$1 WHERE id=$2", [host, guest]);
  await change(add);
  expect((await snapshot()).players).toHaveLength(2);
  expect((await db.query("SELECT rating_eligible FROM round_robin_events")).rows[0].rating_eligible).toBe(false);
});

it("runs two courts from draft through a late arrival, substitution, departure, correction and final standings", async () => {
  await start();
  const opening = await snapshot();
  const first = opening.courts[0];
  const matchId = await score(first, opening.event.schedule_version, 11, 0);
  const corrected = await snapshot();
  expect(await score(corrected.courts[0], corrected.event.schedule_version, 9, 11)).toBe(matchId);
  const added = await change({ roster_additions: [seats[8]] });
  expect(added.capacity.gamesPerPlayerTarget).toBe(4);
  expect(added.warnings.some((warning: { code: string }) => warning.code === "equal_target_adjusted")).toBe(true);
  const late = await snapshot();
  const focus = playerRoundFocus(late.schedule, new Set([people[8]]), 1);
  expect(focus.current).toBeUndefined();
  expect(focus.next!.round_no).toBeGreaterThan(1);
  expect(late.courts.filter(c => c.round_no === 1)).toHaveLength(2);
  const outgoing = late.courts[1].a1_player_id!;
  await change({ roster_change: { outgoingSeatId: "p:" + outgoing, incomingSeatId: seats[9], includeCurrent: true } });
  const swapped = await snapshot();
  expect(playerRoundFocus(swapped.schedule, new Set([people[9]]), 1).current?.court_no).toBe(2);
  expect(playerRoundFocus(swapped.schedule, new Set([outgoing]), 1).next).toBeUndefined();
  expect(swapped.courts[0]).toMatchObject({ match_id: matchId, team1_score: 9, team2_score: 11 });
  const leaving = swapped.courts[1].b1_player_id!;
  const departure = { outgoingSeatId: "p:" + leaving, resolution: "keep_current" };
  // Seven of the remaining eight have a protected game. No common target
  // can fill the remaining courts exactly unless the host allows balancing.
  expect((await change({ roster_change: departure }, 422)).code).toBe("equal_games_unavailable");
  expect(await snapshot()).toEqual(swapped);
  const balanced = await change({ roster_change: { ...departure, allowBalanced: true } });
  expect(balanced.warnings.some((warning: { code: string }) => warning.code === "equal_games_relaxed")).toBe(true);
  const kept = await snapshot();
  const last = playerRoundFocus(kept.schedule, new Set([leaving]), 1);
  expect(last.current?.court_no).toBe(2);
  expect(last.next).toBeUndefined();
  for (let round = 1; round <= kept.event.num_rounds; round++) {
    const state = await snapshot();
    expect(state.event.current_round).toBe(round);
    const current = state.courts.filter(c => c.round_no === round && !c.is_bye);
    for (const court of current.filter(c => !c.match_id)) {
      const result = await score(court, state.event.schedule_version, 11, 6);
      const replay = await score(court, state.event.schedule_version, 11, 6);
      expect(replay).toBe(result);
    }
    if (round < state.event.num_rounds) await db.query("SELECT rr_close_round($1,$2)", [eventId, round]);
  }
  const final = await snapshot();
  await db.query("SELECT rr_complete_event($1,$2,0)", [eventId, final.event.schedule_version]);
  const done = await snapshot();
  expect(done.event.status).toBe("completed");
  const count = done.courts.filter(c => !c.is_bye).length;
  expect((await db.query("SELECT * FROM matches")).rows).toHaveLength(count);
  expect((await db.query("SELECT * FROM match_participants")).rows).toHaveLength(count * 4);
  expect(done.standings.reduce((sum, row) => sum + row.gamesPlayed, 0)).toBe(count * 4);
  expect(done.standings.reduce((sum, row) => sum + row.wins, 0)).toBe(count * 2);
  expect(done.standings.find(row => row.playerId === leaving)?.gamesPlayed).toBe(1);
  expect(done.standings.find(row => row.playerId === people[8])!.gamesPlayed).toBeGreaterThan(0);
  const audit = await db.query<Pick<EventActivity, "change_type" | "changes" | "reason">>(
    "SELECT change_type, changes, reason FROM round_robin_audit",
  );
  const timeline = audit.rows.map(row => describeActivity(row, done.byId));
  expect(timeline).toContainEqual({ title: "Score saved · 11–0", details: ["Round 1 · Court 1"] });
  expect(timeline).toContainEqual({ title: "Score saved · 9–11", details: ["Round 1 · Court 1"] });
  expect(timeline).toContainEqual({ title: "Event completed", details: [`${count} scored · 0 unscored`] });
  expect(timeline.some(entry => entry.title === "Player replaced")).toBe(true);
  expect(timeline.some(entry => entry.title === "Player removed")).toBe(true);
  expect(JSON.stringify(timeline)).not.toMatch(/50000000-0000|schedule_version|request_id/);
  await change({ roster_additions: [seats[10]] }, 422);
  console.info("Round Robin rehearsal", JSON.stringify({ rounds: done.event.num_rounds, matches: count, playerResults: count * 4 }));
}, 30_000);
