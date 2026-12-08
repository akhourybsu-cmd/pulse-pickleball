import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const owner = '10000000-0000-4000-8000-000000000001';
const guest = '10000000-0000-4000-8000-000000000002';
const banned = '10000000-0000-4000-8000-000000000003';
const venue = '20000000-0000-4000-8000-000000000001';
const crew = '20000000-0000-4000-8000-000000000002';
const approvalCrew = '20000000-0000-4000-8000-000000000003';
const expiredCrew = '20000000-0000-4000-8000-000000000004';
const newCrew = '20000000-0000-4000-8000-000000000005';
const migratedTimestamp = new Date('2026-05-01T13:00:00Z');

let db: PGlite;

function quoted(value: string) {
  // Only fixture UUIDs are interpolated into role setup SQL.
  return `'${value}'`;
}
async function asUser<T>(role: 'authenticated' | 'anon', user: string, run: () => Promise<T>, verified = true) {
  await db.exec(`SET ROLE ${role}; SET test.actor = ${quoted(user)}; SET test.verified = ${quoted(String(verified))};`);
  try {
    return await run();
  } finally {
    await db.exec('RESET ROLE; RESET test.actor; RESET test.verified;');
  }
}

async function join(code: string) {
  const query = await db.query<{ result: { status: string; group_id?: string } }>('SELECT join_group_by_code($1) AS result', [code]);
  return query.rows[0].result;
}
async function currentInvite(id: string) {
  const query = await db.query<{ result: { invite_code: string | null; expires_at: string | null } }>('SELECT get_player_community_invite($1) AS result', [id]);
  return query.rows[0].result;
}

describe('player community invite privacy and lifecycle', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
      CREATE ROLE anon;
      CREATE ROLE authenticated;
      CREATE SCHEMA auth;
      GRANT USAGE ON SCHEMA auth TO anon, authenticated;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
        SELECT nullif(current_setting('test.actor', true), '')::uuid
      $$;
      CREATE FUNCTION pulse_has_required_mfa() RETURNS boolean LANGUAGE sql STABLE AS $$
        SELECT coalesce(nullif(current_setting('test.verified', true), '')::boolean, false)
      $$;
      CREATE FUNCTION normalize_invite_code(text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
        SELECT upper(regexp_replace(coalesce($1, ''), '[^A-Za-z0-9]', '', 'g'))
      $$;
      CREATE FUNCTION can_access_private_group(uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$;
      CREATE FUNCTION enforce_rpc_rate_limit(text, int, int) RETURNS void LANGUAGE sql AS $$ SELECT NULL::void $$;
      CREATE FUNCTION generate_group_invite_code() RETURNS text LANGUAGE sql AS $$ SELECT 'NEW-VENUE'::text $$;
      CREATE TABLE groups (
        id uuid PRIMARY KEY, name text NOT NULL, description text, type text NOT NULL DEFAULT 'crew',
        visibility text NOT NULL DEFAULT 'public', join_method text NOT NULL DEFAULT 'invite_only',
        venue_id uuid, invite_code text UNIQUE, invite_code_expires_at timestamptz, cover_url text,
        icon_url text, member_count int, updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE group_members (
        group_id uuid REFERENCES groups(id), user_id uuid, role text, status text, UNIQUE (group_id, user_id)
      );
      CREATE TABLE group_audit_log (group_id uuid, actor_user_id uuid, action text, metadata jsonb);
      CREATE FUNCTION set_group_invite_code() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
      CREATE TRIGGER trigger_set_group_invite_code BEFORE INSERT ON groups FOR EACH ROW EXECUTE FUNCTION set_group_invite_code();
      CREATE FUNCTION update_group_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
      CREATE TRIGGER trigger_groups_updated_at BEFORE UPDATE ON groups FOR EACH ROW EXECUTE FUNCTION update_group_updated_at();
      CREATE FUNCTION record_legacy_invite() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          IF NEW.invite_code IS DISTINCT FROM OLD.invite_code THEN
            INSERT INTO public.group_audit_log (group_id, actor_user_id, action) VALUES (NEW.id, auth.uid(), 'invite_code_rotated');
          END IF;
          RETURN NEW;
        END
      $$;
      CREATE TRIGGER trigger_audit_groups_changes AFTER UPDATE ON groups FOR EACH ROW EXECUTE FUNCTION record_legacy_invite();
      GRANT SELECT ON groups TO anon, authenticated;
      GRANT INSERT, UPDATE ON groups TO authenticated;
      INSERT INTO groups (id, name, type, visibility, join_method, venue_id, invite_code, invite_code_expires_at, updated_at) VALUES
        ('${venue}', 'Venue', 'venue_official', 'public', 'open', '${venue}', 'VEN-123', NULL, '${migratedTimestamp.toISOString()}'),
        ('${crew}', 'Crew', 'crew', 'public', 'invite_only', NULL, 'ABC1-DEF2', NULL, '${migratedTimestamp.toISOString()}'),
        ('${approvalCrew}', 'Approval crew', 'crew', 'unlisted', 'request_to_join', NULL, 'QR-2468', NULL, '${migratedTimestamp.toISOString()}'),
        ('${expiredCrew}', 'Expired crew', 'crew', 'private', 'invite_only', NULL, 'QR-OLD1', now() - interval '1 day', '${migratedTimestamp.toISOString()}');
      INSERT INTO group_members VALUES
        ('${crew}', '${owner}', 'owner', 'active'),
        ('${crew}', '${banned}', 'member', 'banned'),
        ('${venue}', '${owner}', 'owner', 'active');
    `);
    const migration = await readFile(new URL('../../supabase/migrations/20261208111000_private_player_community_invites.sql', import.meta.url), 'utf8');
    await db.exec(migration);
  }, 20_000);

  afterAll(async () => { await db?.close(); });

  it('hides player codes from public and direct reads while preserving issued links and venue metadata', async () => {
    const publicRows = await asUser('anon', '', async () => (await db.query(
      'SELECT id, invite_code, invite_code_expires_at, updated_at FROM groups WHERE id = $1 OR id = $2 ORDER BY id',
      [venue, crew],
    )).rows);
    expect(publicRows).toEqual([
      { id: venue, invite_code: 'VEN-123', invite_code_expires_at: null, updated_at: migratedTimestamp },
      { id: crew, invite_code: null, invite_code_expires_at: null, updated_at: migratedTimestamp },
    ]);
    expect((await db.query('SELECT * FROM group_audit_log')).rows).toEqual([]);

    await asUser('anon', '', async () => {
      await expect(db.query('SELECT * FROM private.player_community_invites')).rejects.toMatchObject({ code: '42501' });
      const { rows } = await db.query('SELECT id, name, is_expired FROM find_group_by_invite_code($1)', ['aBc1 def2']);
      expect(rows).toEqual([{ id: crew, name: 'Crew', is_expired: false }]);
      await expect(db.query('SELECT join_group_by_code($1)', ['ABC1-DEF2'])).rejects.toMatchObject({ code: '42501' });
    });
  });

  it('makes the code available to active verified members while retaining expiry, approval, and bans', async () => {
    await asUser('authenticated', guest, async () => {
      expect(await currentInvite(crew)).toEqual({ invite_code: null, expires_at: null });
      await expect(db.query('SELECT * FROM private.player_community_invites')).rejects.toMatchObject({ code: '42501' });
      expect(await join('ABC1-DEF2')).toMatchObject({ status: 'joined', group_id: crew });
      expect(await join('ABC1-DEF2')).toMatchObject({ status: 'already_member', group_id: crew });
      expect(await currentInvite(crew)).toEqual({ invite_code: 'ABC1-DEF2', expires_at: null });
      expect(await join('QR-2468')).toMatchObject({ status: 'pending', group_id: approvalCrew });
      expect(await join('QR-2468')).toMatchObject({ status: 'pending', group_id: approvalCrew });
      expect(await currentInvite(approvalCrew)).toEqual({ invite_code: null, expires_at: null });
      expect(await join('QR-OLD1')).toMatchObject({ status: 'expired' });
      expect((await db.query('SELECT is_expired FROM find_group_by_invite_code($1)', ['QR-OLD1'])).rows).toEqual([{ is_expired: true }]);
    });

    await asUser('authenticated', banned, async () => {
      expect(await currentInvite(crew)).toEqual({ invite_code: null, expires_at: null });
      expect(await join('ABC1-DEF2')).toMatchObject({ status: 'banned' });
    });
    await asUser('authenticated', guest, async () => {
      await expect(currentInvite(crew)).rejects.toMatchObject({ code: '42501' });
      await expect(join('QR-2468')).rejects.toMatchObject({ code: '42501' });
    }, false);
  });

  it('rotates only under owner authority and keeps player credentials out of audit records and newly created public rows', async () => {
    await asUser('authenticated', guest, async () => {
      await expect(db.query('SELECT regenerate_group_invite_code($1, $2)', [crew, 3600])).rejects.toMatchObject({ code: '42501' });
    });
    await asUser('authenticated', owner, async () => {
      const { rows } = await db.query<{ result: { invite_code: string; expires_at: string } }>(
        'SELECT regenerate_group_invite_code($1, $2) AS result', [crew, 3600],
      );
      const rotated = rows[0].result;
      expect(rotated.invite_code).toMatch(/^[A-F0-9]{4}(?:-[A-F0-9]{4}){2}$/);
      expect(await currentInvite(crew)).toEqual(rotated);
      expect(Date.parse(rotated.expires_at)).toBeGreaterThan(Date.now());
      expect(await join('ABC1-DEF2')).toMatchObject({ status: 'not_found' });
      await expect(db.query('UPDATE groups SET invite_code=$1 WHERE id=$2', ['REVEALED', crew])).rejects.toMatchObject({ code: '23514' });

      await db.query('INSERT INTO groups (id, name, invite_code) VALUES ($1, $2, $3)', [newCrew, 'New crew', 'EXPOSE-ME']);
      expect((await db.query('SELECT invite_code FROM groups WHERE id=$1', [newCrew])).rows).toEqual([{ invite_code: null }]);
      expect((await db.query('SELECT * FROM find_group_by_invite_code($1)', ['EXPOSE-ME'])).rows).toEqual([]);
    });

    const audit = await db.query('SELECT group_id, actor_user_id, action, metadata FROM group_audit_log ORDER BY group_id');
    expect(audit.rows).toEqual([{
      group_id: crew, actor_user_id: owner, action: 'invite_code_rotated',
      metadata: { before: { expires_at: null }, after: { expires_at: expect.any(String) } },
    }]);
    await asUser('authenticated', owner, async () => {
      expect(await currentInvite(venue)).toEqual({ invite_code: null, expires_at: null });
      const { rows } = await db.query<{ result: { invite_code: string; expires_at: null } }>(
        'SELECT regenerate_group_invite_code($1, $2) AS result', [venue, null],
      );
      const rotated = rows[0].result;
      expect(rotated.invite_code).toMatch(/^[A-F0-9]{4}-[A-F0-9]{4}$/);
      expect(rotated.expires_at).toBeNull();
      expect((await db.query('SELECT id FROM find_group_by_invite_code($1)', [rotated.invite_code])).rows).toEqual([{ id: venue }]);
    });
  });
});
