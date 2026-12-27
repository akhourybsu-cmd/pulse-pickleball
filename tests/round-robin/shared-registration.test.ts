import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

const id = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const event = id(1), owner = id(2), player = id(3), group = id(30);
let db: PGlite;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
    CREATE TYPE round_robin_status AS ENUM ('draft','live','completed','voided');
    CREATE TYPE rr_participant_status AS ENUM ('active','removed','withdrawn','replaced');
    CREATE TABLE profiles(id uuid PRIMARY KEY,gender text,display_name text,full_name text);
    CREATE TABLE guest_players(id uuid PRIMARY KEY,linked_user_id uuid);
    CREATE TABLE round_robin_events(id uuid PRIMARY KEY,organizer_id uuid,status round_robin_status DEFAULT 'draft',voided boolean DEFAULT false,
      schedule_version integer DEFAULT 0,current_round integer DEFAULT 1,
      registration_mode text DEFAULT 'open_registration',is_published boolean DEFAULT true,invite_code text,registration_deadline timestamptz,
      venue_id uuid,group_id uuid,group_visibility text DEFAULT 'personal',date date DEFAULT CURRENT_DATE,start_time time,name text DEFAULT 'Friday Lights',
      location text,notes text,format text DEFAULT 'open',num_courts integer DEFAULT 4,num_rounds integer DEFAULT 5,max_players integer DEFAULT 4);
    CREATE TABLE round_robin_schedule(event_id uuid,round_no integer,is_bye boolean DEFAULT false,abandoned boolean DEFAULT false,
      voided_at timestamptz,superseded_by_schedule_id uuid,a1_player_id uuid,a2_player_id uuid,b1_player_id uuid,b2_player_id uuid,
      a1_guest_id uuid,a2_guest_id uuid,b1_guest_id uuid,b2_guest_id uuid);
    CREATE TABLE round_robin_players(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),event_id uuid,player_id uuid,guest_player_id uuid,
      withdrawn_at timestamptz, withdrawal_reason text,
      registration_status text DEFAULT 'confirmed',active boolean DEFAULT true,status rr_participant_status DEFAULT 'active',joined_at timestamptz DEFAULT now(),
      UNIQUE(event_id,player_id),CHECK(active=(status='active')));
    CREATE TABLE venue_round_robin_links(event_id uuid,round_robin_id uuid);
    CREATE TABLE group_events(id uuid PRIMARY KEY,group_id uuid,capacity integer,price_cents integer,currency text,
      start_time timestamptz DEFAULT now()+interval '1 day',registration_closes_at timestamptz,canceled_at timestamptz,
      registration_paused boolean DEFAULT false,waitlist_enabled boolean DEFAULT true,waitlist_limit integer);
    CREATE TABLE group_event_rsvps(event_id uuid,user_id uuid,status text);
    CREATE FUNCTION can_access_private_venue(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT $1 IS DISTINCT FROM '${id(90)}'::uuid $$;
    CREATE FUNCTION can_access_private_group(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT $1 IS DISTINCT FROM '${id(90)}'::uuid $$;
    CREATE FUNCTION can_manage_round_robin(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT coalesce((SELECT organizer_id=$2 FROM round_robin_events WHERE id=$1),false) $$;
    CREATE FUNCTION is_group_member(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
    CREATE FUNCTION is_event_participant(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT EXISTS(SELECT 1 FROM round_robin_players WHERE event_id=$1 AND player_id=$2 AND active) $$;
    CREATE FUNCTION get_public_community(uuid,text) RETURNS jsonb LANGUAGE sql AS $$ SELECT CASE WHEN $1='${group}' THEN '{}'::jsonb END $$;
    CREATE FUNCTION pulse_has_required_mfa() RETURNS boolean LANGUAGE sql AS $$ SELECT coalesce(current_setting('test.mfa',true),'true')<>'false' $$;
    CREATE FUNCTION generate_rr_invite_code() RETURNS text LANGUAGE sql AS $$ SELECT 'XYZ-1234' $$;
  `);
  const migration = readFileSync("supabase/migrations/20261001230000_round_robin_shared_registration.sql", "utf8");
  await db.exec(migration);
  await db.exec(migration);
  const withdrawal = readFileSync("supabase/migrations/20261228130000_round_robin_withdrawal.sql", "utf8");
  await db.exec(withdrawal);
  await db.exec(withdrawal);
  const guestMigration = readFileSync('supabase/migrations/20261003181000_guest_registration_links.sql', 'utf8');
  await db.exec(guestMigration);
  await db.exec(guestMigration);
  const access = readFileSync('supabase/migrations/20261229121000_round_robin_current_court_read.sql', 'utf8');
  await db.exec(access);
  await db.exec(access);
  await db.exec('CREATE TRIGGER rr_events_invite_code_trigger BEFORE INSERT OR UPDATE OF registration_mode ON round_robin_events FOR EACH ROW EXECUTE FUNCTION rr_events_set_invite_code()');
}, 30_000);
beforeEach(async () => {
  await db.exec('RESET ROLE; TRUNCATE guest_players,round_robin_schedule;');
  await db.exec("RESET ROLE; SELECT set_config('test.uid','',false); SELECT set_config('test.mfa','true',false); TRUNCATE round_robin_events,round_robin_players,profiles,venue_round_robin_links,group_events,group_event_rsvps;");
  await db.query("INSERT INTO round_robin_events(id,organizer_id) VALUES($1,$2)", [event, owner]);
  await db.query("INSERT INTO profiles(id,display_name,gender) VALUES($1,'Host','male'),($2,'New Player','female')", [owner, player]);
});
afterAll(async () => { await db?.close(); });
async function asUser(user: string | null = player) { await db.query("SELECT set_config('test.uid',$1,false)", [user ?? ""]); await db.exec(`SET ROLE ${user ? "authenticated" : "anon"}`); }
async function preview(code?: string) { return (await db.query<{ entry: Record<string, unknown> | null }>("SELECT get_round_robin_entry($1,$2) entry", [event, code ?? null])).rows[0].entry; }
async function join(code?: string) { return (await db.query<{ result: Record<string, unknown> }>("SELECT join_round_robin_event($1,$2) result", [event, code ?? null])).rows[0].result; }

it("gives a substitute read-only access to the assigned private event just for their live round", async () => {
  await db.exec("BEGIN");
  try {
    await db.exec(`
      ALTER TABLE round_robin_events ENABLE ROW LEVEL SECURITY;
      ALTER TABLE round_robin_players ENABLE ROW LEVEL SECURITY;
      ALTER TABLE round_robin_schedule ENABLE ROW LEVEL SECURITY;
      GRANT SELECT ON round_robin_events,round_robin_players,round_robin_schedule TO authenticated;
      UPDATE round_robin_events SET status='live',registration_mode='immediate',is_published=false;
      INSERT INTO round_robin_players(event_id,player_id) VALUES('${event}','${owner}');
      INSERT INTO round_robin_schedule(event_id,round_no,a1_player_id) VALUES('${event}',1,'${player}');
    `);
    const canRead = async (allowed: boolean) => {
      for (const table of ["round_robin_events","round_robin_schedule","round_robin_players","my_round_robin_registrations(false)"]) {
        expect((await db.query("SELECT * FROM " + table)).rows, table).toHaveLength(allowed ? 1 : 0);
      }
      expect(!!(await preview())?.can_open).toBe(allowed);
    };
    await asUser(id(99));
    await canRead(false);
    await asUser();
    await canRead(true);
    expect((await db.query("SELECT can_manage_round_robin($1,$2) AS host", [event,player])).rows[0].host).toBe(false);
    await db.exec("RESET ROLE; UPDATE round_robin_events SET current_round=2");
    await asUser();
    await canRead(false);
    await db.exec(`RESET ROLE; UPDATE round_robin_events SET current_round=1;
      INSERT INTO guest_players VALUES('${id(50)}','${player}');
      UPDATE round_robin_schedule SET a1_player_id=NULL,b2_guest_id='${id(50)}'`);
    await asUser();
    await canRead(true);
    for (const update of ["is_bye=true", "abandoned=true", "voided_at=now()", "superseded_by_schedule_id=gen_random_uuid()"]) {
      await db.exec("RESET ROLE; SAVEPOINT before_edit; UPDATE round_robin_schedule SET " + update);
      await asUser();
      await canRead(false);
      await db.exec("ROLLBACK TO SAVEPOINT before_edit");
    }
    await db.exec("RESET ROLE; SELECT set_config('test.mfa','false',false)");
    await asUser();
    await canRead(false);
  } finally { await db.exec("ROLLBACK"); }
});

it("lets a signed-out visitor read only the shared summary, then requires authentication to register", async () => {
  await asUser(null);
  expect(await preview()).toMatchObject({ name: "Friday Lights", can_open: false, confirmed_count: 0 });
  expect(await preview()).not.toHaveProperty("invite_code");
  await expect(join()).rejects.toThrow(/permission denied/);
  await expect(db.query("SELECT * FROM round_robin_players")).rejects.toThrow(/permission denied/);
});
it("actually inserts a first-time registrant when capacity is set and is idempotent", async () => {
  await asUser();
  expect(await join()).toMatchObject({ registration_status: "confirmed" });
  expect(await join()).toMatchObject({ registration_status: "confirmed" });
  expect(await preview()).toMatchObject({ confirmed_count: 1, can_open: true, registration_status: "confirmed" });
  await db.exec("RESET ROLE");
  expect((await db.query("SELECT * FROM round_robin_players")).rows).toHaveLength(1);
});
it("assigns the last seat once and saves later requests to a waitlist excluded from playing", async () => {
  await db.exec("UPDATE round_robin_events SET max_players=1");
  await asUser(owner); await join();
  await asUser();
  expect(await join()).toMatchObject({ registration_status: "waitlisted" });
  expect(await join()).toMatchObject({ registration_status: "waitlisted" });
  expect(await preview()).toMatchObject({ confirmed_count: 1, waitlisted_count: 1, waitlist_position: 1, can_open: false });
  await db.exec("RESET ROLE");
  expect((await db.query("SELECT active,status FROM round_robin_players WHERE player_id=$1", [player])).rows[0]).toEqual({ active: false, status: "removed" });
});
it("requires the correct invite, supports legacy code joins, and preserves private summaries", async () => {
  await db.exec("UPDATE round_robin_events SET registration_mode='invite_only',is_published=false,invite_code='ABC-1234'");
  await asUser(null);
  expect(await preview()).toBeNull(); expect(await preview("wrong")).toBeNull();
  expect(await preview(" abc-1234 ")).toMatchObject({ name: "Friday Lights" });
  await asUser();
  await expect(join()).rejects.toThrow("invitation is unavailable");
  const result = await db.query("SELECT * FROM join_round_robin_by_code(' abc-1234 ')");
  expect(result.rows[0]).toMatchObject({ event_id: event, registration_status: "confirmed" });
  expect(await preview()).toMatchObject({ can_open: true });
});
it.each(["registration_deadline=now()-interval '1 minute'", "status='completed'", "status='voided'", "voided=true", "date=CURRENT_DATE-1", "registration_mode='immediate'"])("blocks closed registration: %s", async change => {
  await db.exec(`UPDATE round_robin_events SET ${change}`);
  await asUser(owner); // Host can preview an immediate event but cannot self-register.
  expect((await preview())?.closed_reason).toBeTruthy();
  await expect(join()).rejects.toThrow();
});
it("reactivates a withdrawn registration without creating a duplicate", async () => {
  await db.query("INSERT INTO round_robin_players(event_id,player_id,active,status,registration_status) VALUES($1,$2,false,'withdrawn','withdrawn')", [event, player]);
  await asUser(); await join();
  expect(await preview()).toMatchObject({ confirmed_count: 1, registration_status: "confirmed" });
});
it("handles unlimited capacity, gender requirements, MFA, and private venue boundaries", async () => {
  await db.exec("UPDATE round_robin_events SET max_players=NULL,format='male'"); await asUser();
  await expect(join()).rejects.toThrow("profile gender");
  await db.exec("RESET ROLE; UPDATE round_robin_events SET format='open'; SELECT set_config('test.mfa','false',false)"); await asUser();
  await expect(join()).rejects.toThrow("verification");
  await db.exec("RESET ROLE; SELECT set_config('test.mfa','true',false)"); await asUser(); await join();
  expect(await preview()).toMatchObject({ max_players: null, registration_status: "confirmed" });
  await db.exec(`RESET ROLE; UPDATE round_robin_events SET venue_id='${id(90)}'`); await asUser();
  expect(await preview()).toBeNull();
  await expect(join()).rejects.toThrow("invitation is unavailable");
});
it("routes venue events into the venue's paid registration instead of bypassing it", async () => {
  await db.exec(`UPDATE round_robin_events SET registration_mode='immediate',is_published=false,group_id='${group}';
    INSERT INTO group_events(id,group_id,price_cents,currency,capacity) VALUES('${id(40)}','${group}',2500,'USD',8);
    INSERT INTO venue_round_robin_links VALUES('${id(40)}','${event}');`);
  await asUser(null);
  expect(await preview()).toMatchObject({ price_cents: 2500, closed_reason: null, venue_registration_path: `/player/community/group/${group}?tab=events&program=${id(40)}` });
  await asUser();
  await expect(join()).rejects.toThrow("through the venue");
  await db.exec("RESET ROLE; UPDATE group_events SET capacity=0,waitlist_enabled=false"); await asUser();
  expect((await preview())?.closed_reason).toContain("waitlist are full");
});
it("does not expose a private host summary before required MFA is completed", async () => {
  await db.exec("UPDATE round_robin_events SET registration_mode='immediate',is_published=false; SELECT set_config('test.mfa','false',false)");
  await asUser(owner);
  expect(await preview()).toBeNull();
});
it("makes quick events joinable by invitation while keeping their bare links private", async () => {
  await db.exec("UPDATE round_robin_events SET registration_mode='immediate',is_published=false");
  await asUser(null);
  expect(await preview()).toBeNull();
  expect(await preview('XYZ-1234')).toMatchObject({ name: 'Friday Lights', closed_reason: null });
  await asUser();
  await expect(join()).rejects.toThrow('invitation is unavailable');
  expect(await join('XYZ-1234')).toMatchObject({ registration_status: 'confirmed' });
});


it('reuses a claimed guest registration when rejoining, including waitlists', async () => {
  await db.query('INSERT INTO guest_players VALUES($1,$2)', [id(80), player]);
  await db.query("INSERT INTO round_robin_players(event_id,guest_player_id,active,status) VALUES($1,$2,false,'withdrawn')", [event,id(80)]);
  await asUser();
  expect(await join()).toMatchObject({ registration_status: 'confirmed' });
  expect(await join()).toMatchObject({ registration_status: 'confirmed' });
  expect(await preview()).toMatchObject({ registration_status: 'confirmed' });
  await db.exec('RESET ROLE');
  expect((await db.query('SELECT player_id,guest_player_id FROM round_robin_players')).rows).toEqual([{ player_id: null, guest_player_id: id(80) }]);
  await db.exec("UPDATE round_robin_players SET active=false,status='removed',registration_status='waitlisted'");
  await asUser();
  expect(await join()).toMatchObject({ registration_status: 'waitlisted' });
  expect(await preview()).toMatchObject({ registration_status: 'waitlisted', waitlist_position: 1, can_open: false });
});

const withdraw = (expected = "confirmed") =>
  db.query<{ ok: boolean }>("SELECT rr_withdraw_registration($1, $2) AS ok", [event, expected]);

it("withdraws one direct seat, invalidates the host preview once and allows rejoining", async () => {
  await asUser();
  await join();
  expect((await withdraw()).rows[0].ok).toBe(true);
  await withdraw();
  expect(await preview()).toMatchObject({ confirmed_count: 0, registration_status: null, can_open: false });
  await db.exec("RESET ROLE");
  expect((await db.query("SELECT schedule_version FROM round_robin_events")).rows).toEqual([{ schedule_version: 1 }]);
  expect((await db.query("SELECT active,status FROM round_robin_players")).rows).toEqual([{ active: false, status: "withdrawn" }]);
  await asUser();
  expect(await join()).toMatchObject({ registration_status: "confirmed" });
});

it("handles a linked guest and never gives up a seat after an unseen promotion", async () => {
  await db.query("INSERT INTO guest_players VALUES($1,$2)", [id(80), player]);
  await db.query("INSERT INTO round_robin_players(event_id,guest_player_id) VALUES($1,$2)", [event, id(80)]);
  await asUser();
  await expect(withdraw("waitlisted")).rejects.toThrow(/registration changed/);
  expect((await withdraw()).rows[0].ok).toBe(true);
});

it("releases a waitlist place without changing playing assignments", async () => {
  await db.query("INSERT INTO round_robin_players(event_id,player_id,status,active,registration_status) VALUES($1,$2,'removed',false,'waitlisted')", [event,player]);
  await asUser();
  await expect(withdraw()).rejects.toThrow(/registration changed/);
  expect((await withdraw("waitlisted")).rows[0].ok).toBe(true);
  expect(await preview()).toMatchObject({ waitlisted_count: 0, registration_status: null });
  await db.exec("RESET ROLE");
  expect((await db.query("SELECT schedule_version FROM round_robin_events")).rows).toEqual([{ schedule_version: 0 }]);
});

it("rejects anonymous, unrelated, unverified and organizer withdrawals", async () => {
  await db.query("INSERT INTO round_robin_players(event_id,player_id) VALUES($1,$2),($1,$3)", [event, player, owner]);
  await asUser(null);
  await expect(withdraw()).rejects.toThrow(/permission denied/);
  await asUser(id(75));
  await expect(withdraw()).rejects.toThrow(/eligible/);
  await asUser(owner);
  await expect(withdraw()).rejects.toThrow(/eligible/);
  await asUser();
  await db.exec("SELECT set_config('test.mfa','false',false)");
  await expect(withdraw()).rejects.toThrow(/verify/);
});

it.each(["status='live'", "status='completed'", "voided=true", "registration_deadline=now()-interval '1 minute'"])(
  "leaves the seat untouched once play or the cutoff wins the race (%s)", async update => {
    await asUser(); await join();
    await db.exec("RESET ROLE; UPDATE round_robin_events SET " + update);
    await asUser();
    await expect(withdraw()).rejects.toThrow(/closed/);
    await db.exec("RESET ROLE");
    expect((await db.query("SELECT active FROM round_robin_players")).rows[0]).toMatchObject({ active: true });
  });

it("keeps venue registration and payment flows separate", async () => {
  await asUser(); await join();
  await db.exec("RESET ROLE");
  await db.query("INSERT INTO venue_round_robin_links(event_id,round_robin_id) VALUES($1,$2)", [id(77),event]);
  await asUser();
  await expect(withdraw()).rejects.toThrow(/venue/);
});
