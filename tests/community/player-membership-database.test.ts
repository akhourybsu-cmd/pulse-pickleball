import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

const id = (index: number) => `a0000000-0000-0000-0000-${String(index).padStart(12, "0")}`;
const owner = id(1);
const moderator = id(2);
const member = id(3);
const applicant = id(4);
const banned = id(5);
const visitor = id(6);
const formerOwner = id(7);
const publicGroup = id(11);
const privateGroup = id(12);
const openGroup = id(13);
const inviteGroup = id(14);
const venueGroup = id(15);
const venueId = id(16);
const transferredGroup = id(17);
const ambiguousGroup = id(18);
let db: PGlite;

const migration = (file: string) =>
  readFileSync(new URL(`../../supabase/migrations/${file}`, import.meta.url), "utf8");

async function asViewer<T>(
  user: string | null,
  sql: string,
  params: unknown[] = [],
) {
  await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [user ?? ""]);
  await db.exec(user ? "SET ROLE authenticated" : "SET ROLE anon");
  try {
    return await db.query<T>(sql, params);
  } finally {
    await db.exec("RESET ROLE");
  }
}

const roster = async (user: string | null, group = publicGroup) =>
  (await asViewer<{ user_id: string; status: string }>(
    user,
    "SELECT user_id, status FROM group_members WHERE group_id = $1 ORDER BY user_id",
    [group],
  )).rows;

const join = async (user: string, group: string) =>
  (await asViewer<{ result: { status: string; group_id?: string; group_name?: string } }>(
    user,
    "SELECT join_player_community($1) AS result",
    [group],
  )).rows[0].result;

const changeStatus = (actor: string, target: string, status: string) =>
  asViewer(actor, "UPDATE group_members SET status = $3 WHERE group_id = $1 AND user_id = $2 RETURNING id", [
    publicGroup, target, status,
  ]);

const remove = (actor: string, target: string, group = publicGroup) =>
  asViewer(actor, "DELETE FROM group_members WHERE group_id = $1 AND user_id = $2 RETURNING id", [group, target]);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE authenticated;
    CREATE ROLE anon;
    CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE SCHEMA private;
    REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
    GRANT USAGE ON SCHEMA auth TO authenticated, anon;
    CREATE TABLE auth.users (id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    CREATE FUNCTION pulse_has_required_mfa() RETURNS boolean LANGUAGE sql STABLE AS $$
      SELECT current_setting('test.mfa', true) IS DISTINCT FROM 'unverified'
    $$;
    CREATE TABLE courts (id uuid PRIMARY KEY);
    CREATE TABLE venues (id uuid PRIMARY KEY, owner_id uuid);
    CREATE TABLE venue_staff (
      venue_id uuid REFERENCES venues(id), user_id uuid REFERENCES auth.users(id), role text,
      invited_by uuid, accepted_at timestamptz, is_active boolean, status text,
      PRIMARY KEY (venue_id, user_id)
    );
    CREATE PUBLICATION supabase_realtime;
  `);
  await db.exec(migration("20251228132633_d69499aa-db57-426f-ae22-ada2517268b1.sql"));
  await db.exec(migration("20260103012125_30acc405-80ff-4759-9cec-868686023255.sql"));
  await db.exec(migration("20260630000000_group_members_role_escalation_guard.sql"));
  const auditSql = migration("20260630135000_8706a84e-9408-46d7-87ec-8f7a79d88ab1.sql");
  await db.exec(auditSql.slice(auditSql.indexOf("CREATE TABLE IF NOT EXISTS public.group_audit_log")));
  const transferSql = migration("20260906100000_venue_ownership_and_premium_chat.sql");
  await db.exec(transferSql.slice(
    transferSql.indexOf("CREATE OR REPLACE FUNCTION public.transfer_group_ownership"),
    transferSql.indexOf("-- Chat read state is independent"),
  ));
  await db.exec(`
    GRANT SELECT ON groups, group_members TO anon;
    GRANT SELECT, INSERT, UPDATE, DELETE ON groups, group_members TO authenticated;
  `);
  await db.query("INSERT INTO auth.users SELECT unnest($1::uuid[])", [[owner, moderator, member, applicant, banned, visitor, formerOwner]]);
  await db.query("INSERT INTO venues VALUES ($1, $2)", [venueId, owner]);
  await db.query(`
    INSERT INTO groups (id, name, created_by)
    VALUES ($1, 'Already transferred', $3), ($2, 'Needs owner review', $3)
  `, [transferredGroup, ambiguousGroup, owner]);
  await db.query(`
    INSERT INTO group_members (group_id, user_id, role)
    VALUES ($1, $3, 'member'), ($2, $3, 'owner'), ($2, $4, 'owner')
  `, [transferredGroup, ambiguousGroup, member, moderator]);
  await asViewer(owner, "SELECT transfer_group_ownership($1, $2)", [transferredGroup, member]);
  await db.exec(migration("20261208110000_player_community_membership_authority.sql"));
  await db.exec("ALTER TABLE groups ADD COLUMN city text, ADD COLUMN state text");
  await db.exec(migration("20261208113000_player_community_creation_and_requests.sql"));
}, 30_000);

beforeEach(async () => {
  await db.exec(`
    SELECT set_config('test.mfa', 'verified', false), set_config('request.jwt.claim.sub', '', false);
  `);
  await db.query("DELETE FROM groups WHERE id = ANY($1::uuid[])", [[publicGroup, privateGroup, openGroup, inviteGroup, venueGroup]]);
  await db.query(`
    INSERT INTO groups (id, name, created_by, visibility, join_method, type, venue_id)
    VALUES ($1, 'Neighborhood games', $6, 'public', 'request_to_join', 'crew', NULL),
      ($2, 'Private games', $6, 'private', 'request_to_join', 'crew', NULL),
      ($3, 'Open games', $6, 'public', 'open', 'open_play', NULL),
      ($4, 'Invite games', $6, 'public', 'invite_only', 'crew', NULL),
      ($5, 'Venue games', $6, 'public', 'open', 'venue_official', $7)
  `, [publicGroup, privateGroup, openGroup, inviteGroup, venueGroup, owner, venueId]);
  await db.query(`
    INSERT INTO group_members (group_id, user_id, role, status)
    VALUES ($1, $3, 'moderator', 'active'), ($1, $4, 'member', 'active'),
      ($1, $5, 'member', 'pending'), ($1, $6, 'member', 'banned'),
      ($2, $5, 'member', 'pending'), ($2, $6, 'member', 'banned')
  `, [publicGroup, privateGroup, moderator, member, applicant, banned]);
});

afterAll(async () => {
  await db?.close();
});

it("confirms joins and requests from their stored state", async () => {
  expect(await join(visitor, openGroup)).toEqual({
    status: "joined", group_id: openGroup, group_name: "Open games",
  });
  expect(await join(visitor, openGroup)).toMatchObject({ status: "already_member" });
  expect(await join(visitor, publicGroup)).toMatchObject({ status: "pending", group_id: publicGroup });
  expect(await join(visitor, publicGroup)).toMatchObject({ status: "pending" });
  expect(await join(banned, publicGroup)).toMatchObject({ status: "banned" });
  expect(await join(visitor, inviteGroup)).toMatchObject({ status: "invite_required" });
  expect(await join(visitor, privateGroup)).toMatchObject({ status: "not_found" });
  expect(await join(visitor, venueGroup)).toMatchObject({ status: "not_found" });
});

it("keeps legacy public joins subject to ordinary join and role rules", async () => {
  const insert = (group: string, role: string, status: string) => asViewer(
    visitor,
    "INSERT INTO group_members (group_id, user_id, role, status) VALUES ($1, $2, $3, $4)",
    [group, visitor, role, status],
  );
  await expect(insert(publicGroup, "member", "active")).rejects.toThrow(/invitation or approval/);
  await expect(insert(openGroup, "moderator", "active")).rejects.toThrow(/invitation or approval/);
  await expect(insert(privateGroup, "member", "pending")).rejects.toThrow(/invitation or approval/);
  await expect(insert(inviteGroup, "member", "active")).rejects.toThrow(/invitation or approval/);
  await insert(publicGroup, "member", "pending");
  expect(await join(visitor, publicGroup)).toMatchObject({ status: "pending" });
  await insert(openGroup, "member", "active");
  expect(await join(visitor, openGroup)).toMatchObject({ status: "already_member" });
});

it.each(["private", "unlisted"])("creates a %s community with an active owner and normalized details", async (visibility) => {
  const created = await asViewer<{ id: string; created_by: string; name: string; city: string; member_count: number }>(
    owner,
    "SELECT * FROM create_player_community(' Weekend Crew ', 'crew', $1, 'invite_only', NULL, ' Bridgewater ', 'MA')",
    [visibility],
  );
  const community = created.rows[0];
  expect(community).toMatchObject({ created_by: owner, name: "Weekend Crew", city: "Bridgewater", member_count: 1 });
  expect(await roster(owner, community.id)).toEqual([{ user_id: owner, status: "active" }]);
  expect((await asViewer(visitor, "SELECT id FROM groups WHERE id = $1", [community.id])).rows).toHaveLength(0);
  await expect(asViewer(owner, "SELECT create_player_community('Facility', 'venue_official', 'public', 'open')"))
    .rejects.toThrow(/player community type/);
});

it("lists and withdraws only the applicant’s own open requests, including private ones", async () => {
  const listed = await asViewer<{ id: string; group_id: string; name: string }>(applicant, "SELECT * FROM list_my_player_community_join_requests()");
  expect(listed.rows).toEqual(expect.arrayContaining([
    expect.objectContaining({ group_id: privateGroup, name: "Private games" }),
    expect.objectContaining({ group_id: publicGroup, name: "Neighborhood games" }),
  ]));
  expect((await asViewer(visitor, "SELECT * FROM list_my_player_community_join_requests()")).rows).toEqual([]);
  const request = listed.rows.find((row) => row.group_id === privateGroup)!;
  expect((await asViewer(applicant, "DELETE FROM group_members WHERE id = $1 AND status = 'pending' RETURNING id", [request.id])).rows).toHaveLength(1);
  expect((await asViewer(applicant, "SELECT * FROM list_my_player_community_join_requests()")).rows).not.toContainEqual(request);
});

it("limits roster visibility and lets applicants read their own private status", async () => {
  expect(await roster(null)).toEqual([]);
  expect(await roster(visitor)).toEqual([]);
  expect(await roster(member)).toEqual(
    [owner, moderator, member].map(user_id => ({ user_id, status: "active" })),
  );
  expect(await roster(moderator)).toContainEqual({ user_id: applicant, status: "pending" });
  expect(await roster(owner)).toContainEqual({ user_id: banned, status: "banned" });
  expect(await roster(applicant, privateGroup)).toEqual([{ user_id: applicant, status: "pending" }]);
  expect(await roster(banned, privateGroup)).toEqual([{ user_id: banned, status: "banned" }]);
  expect((await asViewer(applicant, "SELECT id FROM groups WHERE id = $1", [privateGroup])).rows).toEqual([]);
});

it("applies separate approval and removal permissions to moderators", async () => {
  expect((await changeStatus(moderator, applicant, "active")).rows).toHaveLength(1);
  await expect(changeStatus(moderator, member, "banned")).rejects.toThrow(/community permissions/);
  await expect(remove(moderator, member)).rejects.toThrow(/cannot be removed/);
  await db.query("UPDATE groups SET settings = $2 WHERE id = $1", [
    publicGroup, { moderators_can_approve_members: false, moderators_can_remove_members: true },
  ]);
  expect((await join(visitor, publicGroup)).status).toBe("pending");
  expect((await changeStatus(moderator, visitor, "active")).rows).toEqual([]);
  expect((await remove(moderator, visitor)).rows).toEqual([]);
  expect((await changeStatus(moderator, member, "banned")).rows).toHaveLength(1);
  expect(await roster(moderator)).toContainEqual({ user_id: member, status: "banned" });
  expect(await roster(applicant)).not.toContainEqual({ user_id: member, status: "banned" });
  expect(await join(member, publicGroup)).toMatchObject({ status: "banned" });
  expect((await remove(moderator, applicant)).rows).toHaveLength(1);
  expect((await remove(owner, visitor)).rows).toHaveLength(1);
});

it("keeps ownership transfer and role changes separate from moderation", async () => {
  const setRole = (actor: string, target: string, role: string) => asViewer(
    actor,
    "UPDATE group_members SET role = $3 WHERE group_id = $1 AND user_id = $2 RETURNING id",
    [publicGroup, target, role],
  );
  await expect(remove(owner, owner)).rejects.toThrow(/cannot be removed/);
  await expect(remove(moderator, owner)).rejects.toThrow(/cannot be removed/);
  await expect(setRole(moderator, member, "moderator")).rejects.toThrow(/community permissions/);
  await expect(setRole(moderator, owner, "member")).rejects.toThrow(/ownership transfer/);
  await expect(setRole(owner, member, "owner")).rejects.toThrow(/ownership transfer/);
  expect((await setRole(owner, member, "moderator")).rows).toHaveLength(1);
  expect((await setRole(owner, member, "member")).rows).toHaveLength(1);
  await asViewer(owner, "SELECT transfer_group_ownership($1, $2)", [publicGroup, member]);
  expect((await db.query("SELECT user_id FROM group_members WHERE group_id = $1 AND role = 'owner'", [publicGroup])).rows)
    .toEqual([{ user_id: member }]);
  expect((await remove(owner, owner)).rows).toHaveLength(1);
});

it("allows self read markers and departure while keeping bans in place", async () => {
  expect((await asViewer(member, "UPDATE group_members SET display_order = 2, last_read_at = now() WHERE group_id = $1 AND user_id = $2 RETURNING id", [
    publicGroup, member,
  ])).rows).toHaveLength(1);
  await expect(changeStatus(applicant, applicant, "active")).rejects.toThrow(/cannot be changed directly/);
  await expect(remove(banned, banned, privateGroup)).rejects.toThrow(/cannot be removed/);
  expect((await remove(applicant, applicant, privateGroup)).rows).toHaveLength(1);
  expect((await remove(member, member)).rows).toHaveLength(1);
});

it("records and reconciles custody across player community transfers", async () => {
  expect((await db.query("SELECT id, created_by FROM groups WHERE id = ANY($1::uuid[]) ORDER BY id", [
    [transferredGroup, ambiguousGroup],
  ])).rows).toEqual([{ id: transferredGroup, created_by: member }, { id: ambiguousGroup, created_by: owner }]);
  expect((await db.query("SELECT target_user_id, metadata FROM group_audit_log WHERE group_id = $1 AND action = 'ownership_custody_reconciled'", [
    transferredGroup,
  ])).rows).toEqual([{ target_user_id: member, metadata: { previous_custodian_id: owner, current_owner_id: member } }]);

  const group = id(21);
  await db.query("INSERT INTO groups (id, name, created_by) VALUES ($1, 'Retained club', $2)", [group, formerOwner]);
  await db.query("INSERT INTO group_members (group_id, user_id) VALUES ($1, $2)", [group, member]);
  await expect(asViewer(formerOwner, "UPDATE groups SET created_by = $2 WHERE id = $1", [group, member]))
    .rejects.toThrow(/Transfer ownership/);
  await db.exec("SELECT set_config('test.mfa', 'unverified', false)");
  await expect(asViewer(formerOwner, "SELECT transfer_group_ownership($1, $2)", [group, member]))
    .rejects.toThrow(/Sign in required/);
  await db.exec("SELECT set_config('test.mfa', 'verified', false)");
  await asViewer(formerOwner, "SELECT transfer_group_ownership($1, $2)", [group, member]);
  await db.query("DELETE FROM auth.users WHERE id = $1", [formerOwner]);

  expect((await db.query("SELECT created_by FROM groups WHERE id = $1", [group])).rows)
    .toEqual([{ created_by: member }]);
  expect((await db.query("SELECT actor_user_id, target_user_id, metadata FROM group_audit_log WHERE group_id = $1 AND action = 'ownership_transferred'", [
    group,
  ])).rows).toEqual([{ actor_user_id: formerOwner, target_user_id: member, metadata: { previous_owner_id: formerOwner, new_owner_id: member } }]);
});

it("requires MFA on player membership changes and preserves existing venue joins and community deletion", async () => {
  await db.exec("SELECT set_config('test.mfa', 'unverified', false)");
  await expect(join(visitor, openGroup)).rejects.toThrow(/Sign in required/);
  expect(await roster(owner)).toEqual([]);
  await asViewer(visitor, "INSERT INTO group_members (group_id, user_id) VALUES ($1, $2)", [venueGroup, visitor]);
  expect(await roster(null, venueGroup)).toContainEqual({ user_id: visitor, status: "active" });
  await db.exec("SELECT set_config('test.mfa', 'verified', false)");
  expect((await asViewer(owner, "DELETE FROM groups WHERE id = $1 RETURNING id", [publicGroup])).rows)
    .toEqual([{ id: publicGroup }]);
  expect((await db.query("SELECT * FROM group_members WHERE group_id = $1", [publicGroup])).rows).toEqual([]);
});

it("preserves the existing venue ownership handoff", async () => {
  await asViewer(visitor, "INSERT INTO group_members (group_id, user_id) VALUES ($1, $2)", [venueGroup, visitor]);
  await asViewer(owner, "SELECT transfer_group_ownership($1, $2)", [venueGroup, visitor]);
  expect((await db.query("SELECT owner_id FROM venues WHERE id = $1", [venueId])).rows)
    .toEqual([{ owner_id: visitor }]);
  expect((await db.query("SELECT user_id, role FROM venue_staff WHERE venue_id = $1 ORDER BY user_id", [venueId])).rows)
    .toEqual([{ user_id: owner, role: "manager" }, { user_id: visitor, role: "owner" }]);
  expect((await db.query("SELECT created_by FROM groups WHERE id = $1", [venueGroup])).rows)
    .toEqual([{ created_by: owner }]);
});
