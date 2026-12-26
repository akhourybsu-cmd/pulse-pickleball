import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

const sql = (file: string) => readFileSync("supabase/migrations/" + file, "utf8");
const listing = "00000000-0000-4000-8000-000000000001";
const first = "00000000-0000-4000-8000-000000000002";
const second = "00000000-0000-4000-8000-000000000003";
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  const events = sql("20260110024411_163dab90-dfdb-4fcd-b2ec-c845b8026a32.sql");
  const triggerEnd = "EXECUTE FUNCTION public.sync_unified_event_participants();";
  const sync = events.slice(events.indexOf("CREATE OR REPLACE FUNCTION public.sync_unified_event_participants()"),
    events.indexOf(triggerEnd) + triggerEnd.length);
  await db.exec(`
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$
      SELECT nullif(current_setting('test.uid', true), '')::uuid
    $$;
    CREATE TABLE public.unified_events (
      id uuid PRIMARY KEY, status text DEFAULT 'registration_open', visibility text DEFAULT 'public',
      is_published boolean DEFAULT true, start_time timestamptz DEFAULT now() + interval '7 days',
      legacy_id uuid, event_type text DEFAULT 'open_play', price numeric DEFAULT 0, price_label text,
      max_participants int DEFAULT 1, current_participants int DEFAULT 0,
      waitlist_enabled boolean DEFAULT true, waitlist_max int
    );
    CREATE TABLE public.event_registrations (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_id uuid, user_id uuid, team_id uuid,
      status text, registered_at timestamptz DEFAULT now(), confirmed_at timestamptz,
      cancelled_at timestamptz, checked_in_at timestamptz, promoted_at timestamptz,
      promotion_deadline timestamptz, promotion_notified_at timestamptz,
      waitlist_position int, auto_expired boolean, UNIQUE(event_id, user_id)
    );
    GRANT USAGE ON SCHEMA auth TO authenticated;
    GRANT SELECT ON unified_events TO authenticated;
    GRANT SELECT, INSERT, UPDATE ON event_registrations TO authenticated;
    ALTER TABLE event_registrations ENABLE ROW LEVEL SECURITY;
    CREATE POLICY player ON event_registrations USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
    ${sync}
  `);
  await db.exec(sql("20261226165000_player_event_registration.sql"));
}, 30000);

beforeEach(async () => {
  await db.exec("TRUNCATE event_registrations, unified_events");
  await db.query("INSERT INTO unified_events(id) VALUES ($1)", [listing]);
});
afterAll(async () => { await db.close(); });

async function join(player: string, waitlist = false, requestedPlayer = player) {
  await db.query("SELECT set_config('test.uid', $1, false)", [player]);
  await db.exec("SET ROLE authenticated");
  try {
    const { rows } = await db.query<{ status: string }>(
      "SELECT register_free_play_event($1, $2, $3) AS status", [listing, requestedPlayer, waitlist]);
    return rows[0].status;
  } finally {
    await db.exec("RESET ROLE");
  }
}

it("uses the real participant counter and requires consent when availability changes", async () => {
  await expect(join(first, true)).rejects.toThrow("Availability changed");
  expect(await join(first)).toBe("confirmed");
  await expect(join(second)).rejects.toThrow("Availability changed");
  expect(await join(second, true)).toBe("waitlisted");
  await expect(join(first, true)).rejects.toThrow("current registration");
  expect((await db.query("SELECT current_participants FROM unified_events")).rows).toEqual([{ current_participants: 1 }]);
});

it("allows a cancelled player to return without duplicating the registration or resetting check-in", async () => {
  expect(await join(first)).toBe("confirmed");
  await db.exec("UPDATE event_registrations SET status = 'cancelled', cancelled_at = now(), waitlist_position = 4");
  expect(await join(first)).toBe("confirmed");
  expect((await db.query("SELECT status, cancelled_at, waitlist_position FROM event_registrations")).rows)
    .toEqual([{ status: "confirmed", cancelled_at: null, waitlist_position: null }]);
  await db.exec("UPDATE event_registrations SET status = 'checked_in'");
  await expect(join(first, true)).rejects.toThrow("current registration");
});

it("doesn't enroll another account, override a team or bypass a capped waitlist", async () => {
  await expect(join(first, false, second)).rejects.toThrow("Sign in");
  await db.exec("UPDATE unified_events SET waitlist_max = 2");
  expect(await join(first)).toBe("confirmed");
  await expect(join(second, true)).rejects.toThrow("Availability changed");
  await db.exec("UPDATE event_registrations SET status = 'cancelled', team_id = gen_random_uuid()");
  await expect(join(first)).rejects.toThrow("current registration");
});

it.each([
  "price = 5.5", "price_label = 'Pay at venue'", "visibility = 'invite_only'", "is_published = false",
  "status = 'registration_closed'", "legacy_id = gen_random_uuid()", "start_time = now()",
  "event_type = 'tournament'", "event_type = 'league'",
])("doesn't register players when %s", async (change) => {
  await db.exec("UPDATE unified_events SET " + change);
  await expect(join(first)).rejects.toThrow("Registration is unavailable");
});
