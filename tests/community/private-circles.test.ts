import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, it } from "vitest";
import { installPlayerGroups, migration } from "./playerDatabase";

const id = (n: number) => `b0000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
const [owner, alex, sam, taylor, other] = [1, 2, 3, 4, 5].map(id);
const [crew, club, venue] = [11, 12, 13].map(id);
let db: PGlite;

async function as<T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []) {
  await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [user ?? ""]);
  await db.exec(user ? "SET ROLE authenticated" : "SET ROLE anon");
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec("RESET ROLE");
  }
}
const create = async (friends: string[], actor: string | null = owner) =>
  (await as<{ id: string }>(actor, "SELECT create_friend_circle(' Friday games ', $1::uuid[]) AS id", [friends]))[0].id;

beforeAll(async () => {
  db = new PGlite();
  await installPlayerGroups(db);
  const messages = migration("20260101003009_1317ff07-b3d9-46fb-b1ec-3e5e6963a0d6.sql");
  await db.exec(messages.slice(messages.indexOf("CREATE TABLE IF NOT EXISTS public.group_messages")));
  await db.exec(`
    ALTER TABLE group_messages ADD COLUMN image_url text;
    ALTER TABLE group_members ADD COLUMN last_chat_read_at timestamptz;
    ALTER TABLE groups ADD COLUMN invite_code_expires_at timestamptz, ADD COLUMN is_venue_verified boolean;
    REVOKE EXECUTE ON FUNCTION pulse_has_required_mfa() FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION pulse_has_required_mfa() TO authenticated;
    CREATE TABLE profiles_public(id uuid, display_name text, full_name text);
    GRANT SELECT ON profiles_public TO authenticated;
    GRANT SELECT, INSERT ON group_messages TO authenticated;
    CREATE TABLE friendships(user_id uuid, friend_id uuid, status text);
    CREATE TABLE user_blocks(blocker_id uuid, blocked_id uuid);
    CREATE TABLE user_messaging_prefs(user_id uuid, dm_privacy text);
    CREATE FUNCTION enforce_rpc_rate_limit(text, int, int) RETURNS void LANGUAGE sql AS $$ SELECT NULL::void $$;
    CREATE FUNCTION normalize_invite_code(text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
      SELECT upper(regexp_replace(coalesce($1, ''), '[^A-Za-z0-9]', '', 'g'))
    $$;
    CREATE FUNCTION can_access_private_group(uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$;
    ALTER TABLE venues ADD COLUMN city text, ADD COLUMN state text, ADD COLUMN name text,
      ADD COLUMN tagline text, ADD COLUMN is_active boolean DEFAULT true,
      ADD COLUMN is_published boolean DEFAULT true, ADD COLUMN is_searchable boolean DEFAULT true;
    CREATE TABLE private_venue_sandboxes (group_id uuid, venue_id uuid);
    CREATE FUNCTION get_public_community(uuid, text) RETURNS jsonb LANGUAGE sql AS $$
      SELECT jsonb_build_object('name', name) FROM groups WHERE id = $1 AND visibility = 'public'
    $$;
  `);
  const privacy = migration("20260620014248_ef1295ad-c3ce-49e0-a2c4-0338404728d8.sql");
  await db.exec(privacy.slice(privacy.indexOf("CREATE OR REPLACE FUNCTION public.is_blocked_between"), privacy.indexOf("-- 6. Friend-only")));
  await db.exec(migration("20260910170000_repair_group_audit_triggers.sql"));
  await db.exec("CREATE TRIGGER trigger_audit_groups_changes AFTER UPDATE ON groups FOR EACH ROW EXECUTE FUNCTION audit_groups_changes()");
  await db.exec(migration("20260930130000_community_discovery.sql"));
  await db.exec(migration("20261208110000_player_community_membership_authority.sql"));
  await db.exec(migration("20261208111000_private_player_community_invites.sql"));
  const content = migration("20261208112000_player_community_content_permissions.sql");
  await db.exec(content.slice(content.indexOf("CREATE FUNCTION public.player_community_module_enabled"), content.indexOf("CREATE FUNCTION public.player_community_file_permission")));
  await db.exec(content.slice(content.indexOf("CREATE OR REPLACE FUNCTION public.social_group_inbox"), content.indexOf("NOTIFY pgrst")));
  await db.exec(migration("20261208113000_player_community_creation_and_requests.sql"));
  await db.query("INSERT INTO auth.users SELECT unnest($1::uuid[])", [[owner, alex, sam, taylor, other]]);
  await db.query("INSERT INTO venues(id, owner_id) VALUES ($1,$2)", [venue, owner]);
  await db.query(`INSERT INTO groups(id,name,created_by,visibility,join_method,type,venue_id)
    VALUES ($1,'Public crew',$4,'public','open','crew',NULL), ($2,'Club',$4,'unlisted','request_to_join','crew',NULL),
      ($3,'Facility',$4,'public','open','venue_official',$3)`, [crew, club, venue, owner]);
  await db.query("INSERT INTO group_members(group_id,user_id,status) VALUES ($1,$2,'active'),($3,$4,'pending')", [crew, alex, club, other]);
  await db.query("UPDATE private.player_community_invites SET code='ABC1-2345' WHERE group_id=$1", [crew]);
  await db.query(`INSERT INTO friendships VALUES ($1,$2,'accepted'), ($3,$1,'accepted'), ($1,$4,'accepted'), ($1,$5,'pending')`,
    [owner, alex, sam, taylor, other]);
  await db.exec(migration("20261227170000_private_communities_and_circles.sql"));
}, 60000);
afterAll(async () => { await db?.close(); });

it("keeps venues public, excludes player groups from discovery and preserves codes and requests", async () => {
  for (const viewer of [null, other]) {
    expect(await as(viewer, "SELECT name FROM groups")).toEqual([{ name: "Facility" }]);
    expect(await as(viewer, "SELECT discover_communities() -> 'items' AS items")).toMatchObject([{ items: [{ name: "Facility" }] }]);
  }
  expect(await as(alex, "SELECT visibility, join_method FROM groups WHERE id=$1", [crew]))
    .toEqual([{ visibility: "private", join_method: "invite_only" }]);
  expect(await as(other, "SELECT name FROM list_my_player_community_join_requests()")).toEqual([{ name: "Club" }]);
  expect(await as(other, "SELECT join_player_community($1)->>'status' AS status", [crew])).toEqual([{ status: "not_found" }]);
  await expect(as(other, "INSERT INTO group_members(group_id,user_id) VALUES ($1,$2)", [crew, other])).rejects.toThrow(/invitation/);
  expect(await as(sam, "SELECT join_group_by_code('abc12345')->>'status' AS status")).toEqual([{ status: "joined" }]);
  await expect(as(taylor, "SELECT code FROM private.player_community_invites")).rejects.toThrow();
  const [{ code }] = await as(owner, "SELECT get_player_community_invite($1)->>'invite_code' AS code", [club]);
  expect(await as(taylor, "SELECT join_group_by_code($1)->>'status' AS status", [code])).toEqual([{ status: "pending" }]);
});

it("normalizes legacy public creation and prevents republishing or converting a player community", async () => {
  const [row] = await as(owner, "SELECT * FROM create_player_community('Crew','crew','public','open')");
  expect(row).toMatchObject({ visibility: "private", join_method: "invite_only", is_circle: false });
  expect(await as(owner, "UPDATE groups SET visibility='public',join_method='open' WHERE id=$1 RETURNING visibility,join_method", [row.id]))
    .toEqual([{ visibility: "private", join_method: "invite_only" }]);
  await expect(as(owner, "UPDATE groups SET is_circle=true WHERE id=$1", [row.id])).rejects.toThrow();
});

it("rejects strangers, duplicates, blocks between invitees, disabled messaging and unverified sessions atomically", async () => {
  await expect(create([alex, sam], null)).rejects.toThrow();
  await expect(create([alex, alex, owner])).rejects.toThrow(/Choose/);
  await expect(create([alex, other])).rejects.toThrow(/cannot join/);
  await db.query("INSERT INTO user_blocks VALUES ($1,$2)", [sam, alex]);
  await expect(create([alex, sam])).rejects.toThrow(/cannot join/);
  await db.exec("DELETE FROM user_blocks");
  await db.query("INSERT INTO user_messaging_prefs VALUES ($1,'nobody')", [sam]);
  await expect(create([alex, sam])).rejects.toThrow(/cannot join/);
  await db.exec("DELETE FROM user_messaging_prefs; SELECT set_config('test.mfa','unverified',false)");
  await expect(create([alex, sam])).rejects.toThrow(/Sign in/);
  await db.exec("SELECT set_config('test.mfa','verified',false)");
  expect((await db.query("SELECT id FROM groups WHERE is_circle")).rows).toHaveLength(0);
});

it("creates a private chat, limits adds to the owner’s friends, respects blocks and transfers custody on exit", async () => {
  const circle = await create([alex, sam, alex]);
  const inbox = (viewer: string) => as(viewer, "SELECT name, is_circle, member_count, unread_count FROM social_group_inbox() WHERE id=$1", [circle]);
  const add = (viewer: string, friend: string) => as(viewer, "SELECT add_circle_friends($1,ARRAY[$2::uuid])", [circle, friend]);
  const leave = (viewer: string) => as(viewer, "SELECT leave_friend_circle($1)", [circle]);
  const send = (viewer: string) => as(viewer, "INSERT INTO group_messages(group_id,user_id,content) VALUES ($1,$2,'Court 3?')", [circle, viewer]);
  expect(await inbox(alex)).toEqual([{ name: "Friday games", is_circle: true, member_count: 3, unread_count: 0 }]);
  expect(await inbox(other)).toEqual([]);
  await expect(send(other)).rejects.toThrow();
  await send(owner);
  expect(await inbox(sam)).toMatchObject([{ unread_count: 1 }]);
  await db.query("INSERT INTO user_blocks VALUES ($1,$2)", [sam, owner]);
  expect(await inbox(sam)).toMatchObject([{ unread_count: 0 }]);
  await db.exec("DELETE FROM user_blocks");
  await expect(as(owner, "SELECT regenerate_group_invite_code($1,NULL)", [circle])).rejects.toThrow(/circle chat/);
  expect(await as(owner, "SELECT get_player_community_invite($1)->>'invite_code' AS code", [circle])).toEqual([{ code: null }]);
  await expect(add(alex, taylor)).rejects.toThrow(/owner/);
  await expect(add(owner, other)).rejects.toThrow(/cannot join/);
  await add(owner, taylor);
  expect(await inbox(taylor)).toMatchObject([{ member_count: 4 }]);
  await expect(as(owner, "SELECT leave_friend_circle($1)", [crew])).rejects.toThrow(/unavailable/);
  await leave(owner);
  expect(await inbox(owner)).toEqual([]);
  await expect(send(owner)).rejects.toThrow();
  expect((await db.query("SELECT created_by FROM groups WHERE id=$1", [circle])).rows[0].created_by).not.toBe(owner);
  await leave(alex);
  await leave(sam);
  await leave(taylor);
  expect((await db.query("SELECT id FROM groups WHERE id=$1", [circle])).rows).toEqual([]);
});
