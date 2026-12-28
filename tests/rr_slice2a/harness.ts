import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { createRoundRobinDatabase } from "../round-robin/fixtures/database";
import { leagueActor } from "../helpers/leagueSimulationDatabase";

export const organizer = randomUUID();
export const event = randomUUID();
export const players = Array.from({ length: 6 }, () => randomUUID());
export const seats = players.map(() => randomUUID());
export const guest = randomUUID();

const files = readdirSync("supabase/migrations");
function migration(prefix: string, from?: string, until?: string) {
  const name = files.find((file) => file.startsWith(prefix + "_"));
  if (!name) throw new Error("Missing migration " + prefix);
  const source = readFileSync("supabase/migrations/" + name, "utf8");
  const start = from ? source.indexOf(from) : 0;
  const end = until ? source.indexOf(until, start) : source.length;
  if (start < 0 || end <= start)
    throw new Error("Missing migration section " + name);
  return source.slice(start, end);
}

export async function participantDatabase() {
  const db = await createRoundRobinDatabase();
  await db.exec(`
    CREATE TABLE auth.users(id uuid PRIMARY KEY);
    ALTER TABLE guest_players ADD COLUMN display_name text;
    ALTER TABLE round_robin_schedule ADD COLUMN original_schedule_id uuid;
    ALTER TABLE round_robin_players ADD UNIQUE(event_id,player_id), ADD UNIQUE(event_id,guest_player_id);
    CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$
      SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
  `);
  await db.exec(
    migration(
      "20260714171355",
      undefined,
      "CREATE OR REPLACE FUNCTION public.rr_plan_participant_change"
    )
  );
  await db.exec(
    migration(
      "20260714173445",
      "CREATE FUNCTION public.rr_plan_participant_change",
      "CREATE FUNCTION public.rr_manage_participant"
    )
  );
  await db.exec(
    migration(
      "20260714174112",
      undefined,
      "DROP FUNCTION IF EXISTS public.rr_manage_participant"
    )
  );
  // The venue migration updates the installed permission check in place.
  await db.exec(
    migration("20260719002414").replace(
      "(v_event.organizer_id = v_actor)",
      "public.can_manage_round_robin(p_event_id,v_actor)"
    )
  );
  await db.exec(migration("20261230130000"));
  return db;
}

export async function seed(db: PGlite) {
  await db.exec(
    "TRUNCATE auth.users,round_robin_events,round_robin_schedule,round_robin_players,round_robin_audit,profiles,guest_players CASCADE"
  );
  await db.query("INSERT INTO auth.users VALUES ($1), ($2)", [
    organizer,
    players[1],
  ]);
  await db.query(
    "INSERT INTO round_robin_events(id,organizer_id,status,rating_eligible) VALUES ($1,$2,'active',true)",
    [event, organizer]
  );
  await db.query(
    "INSERT INTO guest_players(id,display_name) VALUES ($1,'Stand-in')",
    [guest]
  );
  for (const [i, id] of seats.entries()) {
    const isGuest = i === 5;
    await db.query(
      "INSERT INTO round_robin_players(id,event_id,player_id,guest_player_id) VALUES ($1,$2,$3,$4)",
      [id, event, isGuest ? null : players[i], isGuest ? guest : null]
    );
  }
}

export async function schedule(db: PGlite, round = 1, scored = false) {
  const id = randomUUID();
  await db.query(
    `INSERT INTO round_robin_schedule(id,event_id,round_no,court_no,is_bye,
    a1_player_id,a2_player_id,b1_player_id,b2_player_id,team1_score,team2_score)
    VALUES ($1,$2,$3,1,false,$4,$5,$6,$7,$8,$9)`,
    [
      id,
      event,
      round,
      ...players.slice(0, 4),
      scored ? 11 : null,
      scored ? 7 : null,
    ]
  );
  return id;
}

export function call(
  db: PGlite,
  options: {
    request?: string;
    actor?: string | null;
    action?: string;
    preview?: boolean;
    participant?: string;
    version?: number;
    mode?: string;
    substitute?: number;
    gender?: string;
    resolution?: string;
    plan?: Record<string, unknown>;
  } = {}
) {
  const {
    actor = organizer,
    request = randomUUID(),
    action = "withdraw",
    participant = seats[0],
    preview = false,
    version = null,
    mode = "auto",
    substitute,
    gender,
    resolution,
  } = options;
  const replacement =
    substitute == null
      ? null
      : {
          participant_id: seats[substitute],
          guest: gender ? { display_name: "New sub", gender } : undefined,
        };
  return leagueActor(db, actor)<{
    result: {
      schedule_version: number;
      preview: boolean;
      plan: { code?: string; regen?: { reason: string } };
    };
  }>(
    "SELECT public.rr_manage_participant($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) AS result",
    [
      request,
      event,
      participant,
      action,
      "Fixture",
      version,
      mode,
      preview,
      replacement,
      resolution ? { kind: resolution } : null,
      options.plan ?? null,
    ]
  ).then((r) => r.rows[0].result);
}

// Include complete row values so in-place edits also invalidate a preview.
export async function snapshot(db: PGlite) {
  const tables = [
    "round_robin_events",
    "round_robin_players",
    "round_robin_schedule",
    "round_robin_audit",
    "rr_participant_mutation_requests",
  ];
  return Promise.all(
    tables.map(
      async (table) =>
        (
          await db.query(
            `SELECT to_jsonb(t) AS row FROM ${table} t ORDER BY to_jsonb(t)`
          )
        ).rows
    )
  );
}
