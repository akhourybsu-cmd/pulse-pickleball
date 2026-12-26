import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const uuid = (n: number) => `78000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const owner = uuid(1);
const partner = uuid(2);
const opponent = uuid(3);
const failedApprover = uuid(4);
const guests = [uuid(10), uuid(11), uuid(12)];
const sql = (file: string) => readFileSync("supabase/migrations/" + file, "utf8");
let db: PGlite;

async function asUser<T>(id: string | null, query: string, params: unknown[] = []) {
  await db.query("SELECT set_config('test.uid', $1, false)", [id ?? ""]);
  await db.exec(id ? "SET ROLE authenticated" : "SET ROLE anon");
  try {
    return (await db.query<T>(query, params)).rows;
  } finally {
    await db.exec("RESET ROLE");
  }
}

function record(slots: Array<{ team: number; player_id?: string; guest_player_id?: string; guest_note?: string }>, score = 8, ranked = true) {
  return asUser<{ id: string }>(owner, `
    SELECT public.record_casual_match(current_date - 1, 'doubles', 11, $1, $3, 'Cambridge, MA', $2::jsonb) AS id
  `, [score, JSON.stringify(slots), ranked]);
}

const guestSlot = (team: number, index: number, note?: string) => ({
  team, guest_player_id: guests[index], guest_note: note,
});

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    CREATE FUNCTION public.pulse_has_required_mfa() RETURNS boolean LANGUAGE sql STABLE AS
      $$ SELECT current_setting('test.mfa', true) = 'true' $$;
    GRANT USAGE ON SCHEMA auth TO authenticated, anon;

    CREATE TABLE guest_players (id uuid PRIMARY KEY, created_by uuid, archived_at timestamptz, linked_user_id uuid);
    CREATE TABLE matches (
      id uuid PRIMARY KEY, match_date date, team1_score int, team2_score int, created_by uuid,
      match_type text, match_format text, other_location text, status text, rating_eligible boolean,
      verification_status text, count_for_rating boolean DEFAULT true, source text DEFAULT 'manual', voided boolean DEFAULT false
    );
    CREATE TABLE match_participants (
      match_id uuid REFERENCES matches, team int, player_id uuid, guest_player_id uuid REFERENCES guest_players
    );
    CREATE TABLE match_approvals (
      match_id uuid REFERENCES matches, player_id uuid, approved boolean, approved_at timestamptz,
      CONSTRAINT sample_approval_failure CHECK (player_id <> '${failedApprover}')
    );

    GRANT SELECT ON guest_players, matches, match_participants, match_approvals TO authenticated;
    GRANT UPDATE ON match_approvals TO authenticated;
    CREATE POLICY read_lineup ON match_participants FOR SELECT TO authenticated USING (true);
    CREATE POLICY read_votes ON match_approvals FOR SELECT TO authenticated USING (player_id = auth.uid());
    CREATE POLICY confirm_own ON match_approvals FOR UPDATE TO authenticated USING (player_id = auth.uid());
    GRANT INSERT ON matches, match_participants, match_approvals TO authenticated;
    ALTER TABLE matches ENABLE ROW LEVEL SECURITY;
    ALTER TABLE match_participants ENABLE ROW LEVEL SECURITY;
    ALTER TABLE match_approvals ENABLE ROW LEVEL SECURITY;
    CREATE POLICY visible_matches ON matches FOR SELECT TO authenticated USING (true);
    CREATE POLICY own_match ON matches FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid());
    CREATE POLICY own_participants ON match_participants FOR INSERT TO authenticated WITH CHECK (
      EXISTS (SELECT 1 FROM matches WHERE id = match_id AND created_by = auth.uid())
    );
  `);
  await db.exec(sql("20260618231957_3ecd19f8-0412-46be-b0ec-a5d853cf8764.sql"));
  await db.exec(sql("20260620004241_0dd46f8d-1de1-46e3-8a4a-0ea04e57298b.sql").split("-- 2. Update verification-needed")[0]);
  await db.exec(sql("20261130170000_private_guest_player_notes.sql"));
  await db.exec(sql("20261130171000_record_casual_match.sql"));
  await db.exec(sql("20261130190500_guest_player_notes_mfa_policy.sql"));
  await db.exec(sql("20261226164000_casual_score_integrity.sql"));
  await db.query("INSERT INTO guest_players (id, created_by) SELECT unnest($1::uuid[]), $2", [guests, owner]);
}, 30_000);

beforeEach(async () => {
  await db.exec("TRUNCATE match_participants, match_approvals, matches, guest_player_notes");
  await db.query("SELECT set_config('test.mfa', 'true', false)");
});

afterAll(async () => { await db?.close(); });

describe("record an ordinary match under database permissions", () => {
  it("saves the submitted teams and keeps an updated guest note private", async () => {
    const [{ id }] = await record([
      { team: 1, player_id: owner }, { team: 1, player_id: partner },
      { team: 2, player_id: opponent }, guestSlot(2, 0, " Visiting friend "),
    ]);
    expect((await db.query("SELECT status, rating_eligible, count_for_rating, other_location FROM matches WHERE id = $1", [id])).rows)
      .toEqual([{ status: "pending", rating_eligible: false, count_for_rating: false, other_location: "Cambridge, MA" }]);
    expect((await db.query("SELECT team, player_id, guest_player_id FROM match_participants WHERE match_id = $1", [id])).rows)
      .toHaveLength(4);
    expect((await db.query("SELECT player_id, approved FROM match_approvals WHERE match_id = $1 ORDER BY player_id", [id])).rows)
      .toEqual([{ player_id: owner, approved: true }, { player_id: partner, approved: true }, { player_id: opponent, approved: null }]);
    expect(await asUser(owner, "SELECT note FROM guest_player_notes")).toEqual([{ note: "Visiting friend" }]);
    expect(await asUser(opponent, "SELECT id FROM guest_players WHERE id = $1", [guests[0]])).toHaveLength(1);
    expect(await asUser(opponent, "SELECT note FROM guest_player_notes")).toEqual([]);
    await expect(asUser(null, "SELECT note FROM guest_player_notes")).rejects.toThrow(/permission denied/);
  });

  it("finalizes a match with guest opponents and can clear a saved note", async () => {
    await db.query("INSERT INTO guest_player_notes VALUES ($1, 'Old note')", [guests[0]]);
    const [{ id }] = await record([
      { team: 1, player_id: owner }, guestSlot(1, 0, ""), guestSlot(2, 1), guestSlot(2, 2),
    ]);
    expect((await db.query("SELECT status, rating_eligible, count_for_rating FROM matches WHERE id = $1", [id])).rows)
      .toEqual([{ status: "approved", rating_eligible: false, count_for_rating: false }]);
    expect(await asUser(owner, "SELECT note FROM guest_player_notes")).toEqual([{ note: "" }]);
  });

  it.each([true, false])("honors Update Ratings = %s through approval", async ranked => {
    const [{ id }] = await record([
      { team: 1, player_id: owner }, { team: 1, player_id: partner },
      { team: 2, player_id: opponent }, { team: 2, player_id: uuid(5) },
    ], 8, ranked);
    const vote = "SELECT public.confirm_pending_match_score($1, $2, $3, $4, $5) AS state";
    const confirm = (caller: string | null, player = opponent, team = 2, score = 8) =>
      asUser(caller, vote, [id, player, team, 11, score]);
    const changed = [{ state: "changed" }];
    await expect(confirm(null)).rejects.toThrow(/permission denied/);
    expect(await confirm(owner, opponent)).toEqual(changed);
    expect(await confirm(opponent, opponent, 1)).toEqual(changed);
    expect(await confirm(opponent, opponent, 2, 7)).toEqual(changed);
    await db.query("UPDATE matches SET voided = true WHERE id = $1", [id]);
    expect(await confirm(opponent)).toEqual(changed);
    await db.query("UPDATE matches SET voided = false WHERE id = $1", [id]);
    expect(await confirm(opponent)).toEqual([{ state: "approved" }]);
    expect(await confirm(opponent)).toEqual(changed);
    expect(await confirm(uuid(5), uuid(5))).toEqual(changed);
    expect((await db.query("SELECT status, rating_eligible, count_for_rating FROM matches WHERE id = $1", [id])).rows)
      .toEqual([{ status: "approved", rating_eligible: ranked, count_for_rating: ranked }]);
  });

  it("requires a verified session even for the guest note's owner", async () => {
    await db.query("INSERT INTO guest_player_notes VALUES ($1, 'Previous note')", [guests[0]]);
    await db.query("SELECT set_config('test.mfa', 'false', false)");

    expect(await asUser(owner, "SELECT note FROM guest_player_notes")).toEqual([]);
    await expect(record([
      { team: 1, player_id: owner }, guestSlot(1, 0, "Changed"),
      { team: 2, player_id: opponent }, guestSlot(2, 1),
    ])).rejects.toThrow(/row-level security/);
    expect((await db.query("SELECT * FROM matches")).rows).toEqual([]);

    await db.query("SELECT set_config('test.mfa', 'true', false)");
    expect(await asUser(owner, "SELECT note FROM guest_player_notes")).toEqual([{ note: "Previous note" }]);
  });

  it("rolls back the score, roster, and notes if an approval write fails", async () => {
    await db.query("INSERT INTO guest_player_notes VALUES ($1, 'Previous note')", [guests[0]]);
    const slots = [
      { team: 1, player_id: owner }, guestSlot(1, 0, "Changed"),
      { team: 2, player_id: failedApprover }, guestSlot(2, 1),
    ];
    await expect(record(slots)).rejects.toThrow(/sample_approval_failure/);
    expect((await db.query("SELECT * FROM matches")).rows).toEqual([]);
    expect((await db.query("SELECT * FROM match_participants")).rows).toEqual([]);
    expect(await asUser(owner, "SELECT note FROM guest_player_notes")).toEqual([{ note: "Previous note" }]);
  });

  it("rejects duplicate guests and scores without a two-point margin", async () => {
    const slots = [
      { team: 1, player_id: owner }, guestSlot(1, 0),
      { team: 2, player_id: opponent }, guestSlot(2, 0),
    ];
    await expect(record(slots)).rejects.toThrow(/only appear once/);
    slots[3] = guestSlot(2, 1);
    await expect(record(slots, 10)).rejects.toThrow(/at least two points/);
    expect((await db.query("SELECT * FROM matches")).rows).toEqual([]);
  });
});
