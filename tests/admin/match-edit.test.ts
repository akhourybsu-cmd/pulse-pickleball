import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

const sql = "supabase/migrations/20261230120000_atomic_admin_match_edit.sql";
const db = new PGlite();
const id = (n: number) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const original = [1, 2, 3, 4].map(id);
const swap = [1, 3, 2, 4].map(id);
const save = (players: string[], score = 11) =>
  db.query("select admin_save_match_edit($1,'2026-01-01Z',$2,$3,$4) as reset",
    [id(10), original, players, { team1_score: score }]);

beforeAll(async () => {
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
    CREATE TYPE app_role AS ENUM ('admin','user');
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT '${id(5)}'::uuid$$;
    CREATE FUNCTION has_role(uuid,app_role) RETURNS boolean LANGUAGE sql AS $$SELECT current_setting('test.admin')='yes'$$;
    CREATE FUNCTION pulse_has_required_mfa() RETURNS boolean LANGUAGE sql AS $$SELECT current_setting('test.mfa')='yes'$$;
    CREATE TABLE matches(id uuid PRIMARY KEY, updated_at timestamptz, match_date date, team1_score int, team2_score int,
      match_type text, court_id uuid, other_location text, event_id uuid, round_number text, event_court_number int,
      verified_by text[], voided boolean, voided_by uuid, void_reason text, voided_at timestamptz, status text, verification_status text, match_format text);
    CREATE TABLE match_participants(match_id uuid, player_id uuid CHECK(player_id <> '${id(9)}'), guest_player_id uuid,
      team int, UNIQUE(match_id, player_id));
    CREATE TABLE match_approvals(match_id uuid, player_id uuid, approved boolean, approved_at timestamptz);
    CREATE TABLE admin_audit_log(admin_user_id uuid, action text, resource_type text, resource_id text, details jsonb);
    CREATE TABLE match_edits(match_id uuid REFERENCES matches ON DELETE CASCADE, editor_id uuid, changes jsonb, reason text);
    CREATE FUNCTION recalculate_all_ratings_authenticated() RETURNS void LANGUAGE plpgsql AS $$
      BEGIN IF current_setting('test.fail') = 'yes' THEN RAISE EXCEPTION 'forced failure'; END IF; END; $$;
    GRANT USAGE ON SCHEMA auth TO authenticated;
    GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
  `);
  await db.exec(readFileSync(sql, "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261230121000_atomic_admin_match_removal.sql", "utf8"));
}, 30000);
afterAll(() => db.close());
beforeEach(async () => {
  await db.exec(`
    RESET ROLE;
    ALTER TABLE match_participants DISABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS reads ON match_participants;
    TRUNCATE matches,match_participants,match_approvals,match_edits,admin_audit_log;
    INSERT INTO matches(id, updated_at, match_date, team1_score, team2_score, match_type, verified_by, status, other_location)
    VALUES ('${id(10)}', '2026-01-01Z', '2026-01-01', 11, 5, 'casual', ARRAY['old'], 'approved', 'Community park');
    INSERT INTO match_participants(match_id,player_id,team) VALUES
    ${original.map((p,i)=>"('"+id(10)+"','"+p+"',"+(i<2?1:2)+")").join(",")};
    INSERT INTO match_approvals SELECT match_id, player_id, true, now() FROM match_participants;
    SET ROLE authenticated; SET test.admin='yes'; SET test.mfa='yes'; SET test.fail='no';
  `);
});
const snapshot = async () => (await db.query(`
  SELECT (SELECT to_jsonb(m) FROM matches m) AS match,
    (SELECT array_agg(player_id ORDER BY team,player_id) FROM match_participants) AS lineup,
    (SELECT count(*)::int FROM match_approvals WHERE approved) AS approved,
    (SELECT count(*)::int FROM match_edits) AS edits
`)).rows[0];

it("persists a team swap with the same four players and rejects the second editor's old snapshot", async () => {
  await save(swap);
  expect(await snapshot()).toMatchObject({
    match: { other_location: "Community park", verified_by: [], status: "pending" }, lineup: swap, approved: 0, edits: 1,
  });
  await expect(save(original, 12)).rejects.toThrow(/changed/i);
});
it("preserves verification for an unchanged team in another display order", async () => {
  await save([2,1,4,3].map(id));
  expect(await snapshot()).toMatchObject({ lineup: original, approved: 4, edits: 0 });
});
it("rolls back the score, participants, approvals and audit together", async () => {
  const initial = await snapshot();
  await expect(save([1,2,3,9].map(id), 12)).rejects.toThrow();
  expect(await snapshot()).toEqual(initial);
  await db.exec("SET test.fail='yes'");
  await expect(save(swap, 12)).rejects.toThrow("forced failure");
  expect(await snapshot()).toEqual(initial);
});
it("retains row policies, rejects duplicates and requires admin access and current MFA", async () => {
  const initial = await snapshot();
  await expect(save([1,1,2,3].map(id))).rejects.toThrow();
  await db.exec("SET test.admin='no'");
  await expect(save(swap)).rejects.toThrow(/admin/i);
  await db.exec("SET test.admin='yes'; SET test.mfa='no'");
  await expect(save(swap)).rejects.toThrow(/admin/i);
  await db.exec("RESET ROLE; ALTER TABLE match_participants ENABLE ROW LEVEL SECURITY; CREATE POLICY reads ON match_participants FOR SELECT USING (true); SET ROLE authenticated; SET test.mfa='yes'");
  await expect(save(swap, 12)).rejects.toThrow();
  expect(await snapshot()).toEqual(initial);
});

const remove = (action: string, reason = "Test reason") =>
  db.query("select admin_void_or_delete_match($1,'2026-01-01Z',$2,$3)", [id(10), action, reason]);
it("records a void with the administrator and rejects a stale delete", async () => {
  await remove("void");
  expect(await snapshot()).toMatchObject({
    match: { voided: true, voided_by: id(5), void_reason: "Test reason" }, edits: 1,
  });
  await expect(remove("delete")).rejects.toThrow(/changed/i);
});
it("retains the deletion reason after match edits cascade away", async () => {
  await db.exec("INSERT INTO match_edits(match_id,reason) SELECT id,'earlier correction' FROM matches");
  await remove("delete");
  expect(await snapshot()).toMatchObject({ match: null, edits: 0 });
  expect((await db.query("select * from admin_audit_log")).rows).toEqual([{
    admin_user_id: id(5), resource_type: "match", action: "delete_match",
    resource_id: id(10), details: { reason: "Test reason" },
  }]);
});
it.each(["void", "delete"])("guards %s and rolls back on a rating failure", async action => {
  const initial = await snapshot();
  await expect(remove(action, "   ")).rejects.toThrow(/reason/i);
  await db.exec("SET test.admin='no'");
  await expect(remove(action)).rejects.toThrow(/admin/i);
  await db.exec("SET test.admin='yes'; SET test.mfa='no'");
  await expect(remove(action)).rejects.toThrow(/admin/i);
  await db.exec("SET test.mfa='yes'; SET test.fail='yes'");
  await expect(remove(action)).rejects.toThrow("forced failure");
  expect(await snapshot()).toEqual(initial);
  expect((await db.query("select * from admin_audit_log")).rows).toHaveLength(0);
});
