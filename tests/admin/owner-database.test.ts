import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, it, expect } from 'vitest';
import type { UsageReport } from '@/lib/admin/usage';

let db: PGlite;
const owner = '92000000-0000-4000-8000-000000000001';
const alice = '92000000-0000-4000-8000-000000000002';
const bob = '92000000-0000-4000-8000-000000000003';
const test = '92000000-0000-4000-8000-000000000004';
const sim = '92000000-0000-4000-8000-000000000005';
const session = '92000000-0000-4000-8000-000000000006';
const other = '92000000-0000-4000-8000-000000000007';
const migration = (name: string) => readFileSync('supabase/migrations/' + name + '.sql', 'utf8');
const ownerSQL = migration('20261231130000_owner_dashboard');
const actor = async (id: string, sid = session, aal = 'aal1') => db.exec(`
  RESET ROLE;
  SELECT set_config('test.uid','${id}',false), set_config('test.jwt','{"session_id":"${sid}","aal":"${aal}"}',false);
  SET ROLE ${id ? 'authenticated' : 'anon'};
`);
async function usage(days: number | null = 7) {
  const result = await db.query<{ result: UsageReport }>('SELECT public.admin_usage($1) AS result', [days]);
  return result.rows[0].result;
}
async function gate(id = owner) {
  const result = await db.query("SELECT platform_admin_access($1) access, is_platform_superadmin() enabled, has_role($1,'admin') legacy", [id]);
  return result.rows[0];
}
const denial = { access: 'denied', enabled: false, legacy: false };
const grant = { access: 'granted', enabled: true, legacy: true };

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE SCHEMA auth;
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE ROLE service_role;
    CREATE TYPE public.app_role AS ENUM ('admin', 'user');
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
    CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ SELECT current_setting('role') $$;
    CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS $$ SELECT current_setting('test.jwt',true)::jsonb $$;
    CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, created_at timestamptz, email_confirmed_at timestamptz,
      last_sign_in_at timestamptz, deleted_at timestamptz, banned_until timestamptz, is_anonymous boolean DEFAULT false);
    CREATE TABLE auth.sessions (id uuid PRIMARY KEY, user_id uuid);
    CREATE TABLE auth.mfa_factors (user_id uuid, status text);
    CREATE TABLE public.profiles (id uuid PRIMARY KEY, is_test_account boolean, mfa_method text);
    CREATE TABLE public.user_roles (user_id uuid, role app_role);
    CREATE TABLE public.platform_admin_identity (user_id uuid, singleton boolean DEFAULT true);
    CREATE TABLE public.matches (id uuid DEFAULT gen_random_uuid(), created_by uuid, created_at timestamptz, source text, voided boolean, status text DEFAULT 'approved');
    CREATE TABLE public.match_participants (match_id uuid, player_id uuid);
    CREATE TABLE public.league_matches (score_submitted_by uuid, score_submitted_at timestamptz, linked_match_id uuid);
    CREATE TABLE public.round_robin_events (organizer_id uuid, created_at timestamptz, voided boolean);
    CREATE TABLE public.leagues (created_by uuid, created_at timestamptz);
    CREATE TABLE public.groups (created_by uuid, created_at timestamptz, is_circle boolean, venue_id uuid);
    CREATE TABLE public.skill_assessment_attempts (player_id uuid, completed_at timestamptz, status text);
    CREATE TABLE public.direct_messages (sender_id uuid, created_at timestamptz, body text);
    CREATE TABLE public.group_messages (user_id uuid, created_at timestamptz);
    CREATE TABLE public.channel_messages (user_id uuid, created_at timestamptz);
    ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
    CREATE POLICY self_read ON public.user_roles FOR SELECT TO authenticated USING(user_id = auth.uid());
    GRANT SELECT,UPDATE,DELETE,INSERT,TRUNCATE ON user_roles,platform_admin_identity TO authenticated;
    INSERT INTO auth.users(id,email,created_at,email_confirmed_at,last_sign_in_at) VALUES
      ('${owner}','owner@example.test', now(), now(), now()),
      ('${alice}','alice@example.test', now()-interval '1 day', now(), now()),
      ('${bob}','bob@example.test', now()-interval '11 days', null, now()-interval '8 days'),
      ('${test}','test@example.test', now(), now(), now()),
      ('${sim}','sim@pulsetest.local', now(), now(), now());
    INSERT INTO auth.sessions VALUES ('${session}','${owner}'), ('${other}','${alice}');
    INSERT INTO profiles VALUES ('${owner}',false,'none'), ('${test}',true,'none');
    INSERT INTO platform_admin_identity(user_id) VALUES ('${owner}');
    INSERT INTO user_roles VALUES ('${owner}','admin'), ('${alice}','user');
    INSERT INTO matches(created_by,created_at,source,voided) VALUES
      ('${alice}',now(),'manual',false), ('${bob}',now(),'manual',true),
      ('${bob}',now()-interval '7 days','round_robin',false), ('${owner}',now(),'manual',false),
      ('${test}',now(),'manual',false), ('${sim}',now(),'manual',false);
    INSERT INTO matches VALUES ('${session}','${bob}',now(),'league',false,'approved');
    INSERT INTO match_participants SELECT id, '${bob}' FROM matches WHERE created_by IN ('${alice}', '${bob}');
    INSERT INTO match_participants VALUES ('${session}','${alice}'), ('${session}','${test}'), ('${session}','${owner}');
    INSERT INTO matches VALUES ('${other}',null,now(),'manual',false,'pending');
    INSERT INTO match_participants VALUES ('${other}','${alice}');
    INSERT INTO league_matches VALUES ('${bob}',now(),'${session}');
    INSERT INTO direct_messages VALUES ('${alice}',now()-interval '1 day','private message'),
      ('${alice}',now(),'more private text'),('${alice}',now()+interval '1 day','future');
    INSERT INTO channel_messages VALUES ('${bob}',now()-interval '14 days');
    INSERT INTO skill_assessment_attempts VALUES ('${alice}',now(),'started'), ('${alice}',now(),'completed');
  `);
  const binding = migration('20260922100000_platform_admin_venue_control');
  await db.exec(binding.slice(binding.indexOf('CREATE FUNCTION public.protect_platform_admin_identity'), binding.indexOf('DROP POLICY IF EXISTS "Admins can manage')));
  await db.exec(migration('20260922200000_enforce_session_mfa').split('CREATE OR REPLACE FUNCTION public.pulse_has_required_mfa')[0]);
  await db.exec(ownerSQL);
}, 30000);

afterAll(async () => { await db.close(); });

it('blocks anonymous execution, impersonation, assignment changes and role-only grants while keeping other roles', async () => {
  await actor('');
  await expect(usage()).rejects.toMatchObject({ code: '42501' });
  await expect(gate()).rejects.toMatchObject({ code: '42501' });
  await actor(alice, other);
  expect(await gate()).toEqual(denial);
  expect(await gate(alice)).toEqual(denial);
  expect((await db.query("SELECT has_role($1,'user') allowed", [alice])).rows[0]).toEqual({ allowed: true });
  await expect(usage()).rejects.toMatchObject({ code: '42501' });
  await expect(db.exec('UPDATE platform_admin_identity SET singleton = false')).rejects.toMatchObject({ code: '42501' });
  await expect(db.exec('DELETE FROM user_roles')).rejects.toMatchObject({ code: '42501' });
  await db.exec('RESET ROLE');
  await expect(db.query("INSERT INTO user_roles VALUES ($1,'admin')", [alice])).rejects.toThrow('designated');
  // Simulate a stale extra assignment to verify the independent identity check.
  await db.exec(`ALTER TABLE user_roles DISABLE TRIGGER protect_platform_admin_identity;
    INSERT INTO user_roles VALUES ('${alice}','admin');
    ALTER TABLE user_roles ENABLE TRIGGER protect_platform_admin_identity;`);
  await actor(alice, other, 'aal2');
  expect(await gate(alice)).toEqual(denial);
  expect((await db.query("SELECT * FROM user_roles WHERE role = 'admin'")).rows).toEqual([]);
  await db.exec(`RESET ROLE; DELETE FROM user_roles WHERE role = 'admin' AND user_id = '${alice}'`);
});

it('requires a live session and a second factor even for the pinned owner', async () => {
  await actor(owner, other);
  expect(await gate()).toEqual(denial);
  await actor(owner);
  expect(await gate()).toEqual({ ...denial, access: 'setup' });
  await expect(usage()).rejects.toMatchObject({ code: '42501' });
  expect((await db.query('SELECT * FROM user_roles')).rows).toEqual([]);
  await db.exec(`RESET ROLE;
    UPDATE profiles SET mfa_method='email' WHERE id='${owner}';
    INSERT INTO pulse_security.email_proofs(user_id,session_id,email,expires_at)
      VALUES ('${owner}','${session}','owner@example.test',now()-interval '1 minute')`);
  await actor(owner);
  expect(await gate()).toEqual(denial);
  await db.exec("RESET ROLE; UPDATE pulse_security.email_proofs SET expires_at=now()+interval '1 hour'");
  await actor(owner);
  expect(await gate()).toEqual(grant);
  expect((await db.query('SELECT * FROM user_roles')).rows).toHaveLength(1);
  await db.exec(`RESET ROLE; INSERT INTO auth.mfa_factors VALUES ('${owner}','verified')`);
  await actor(owner);
  expect(await gate()).toEqual(denial);
  await actor(owner, session, 'aal2');
  expect(await gate()).toEqual(grant);
  await db.exec(`RESET ROLE; UPDATE auth.users SET banned_until = now() + interval '1 day' WHERE id='${owner}'`);
  await actor(owner, session, 'aal2');
  expect(await gate()).toEqual(denial);
  await db.exec('RESET ROLE; UPDATE auth.users SET banned_until = null');
});

it('counts only eligible actors, rolls up both UTC periods, and keeps personal data out of responses', async () => {
  await db.exec(`RESET ROLE; UPDATE profiles SET mfa_method='authenticator' WHERE id='${owner}'; SET TIME ZONE 'Pacific/Auckland'`);
  await actor(owner, session, 'aal2');
  for (const days of [null, 6, 91]) await expect(usage(days)).rejects.toMatchObject({ code: '22023' });
  const totals = await usage();
  expect(totals).toMatchObject({ days: 7, accounts: 2, verified: 1, confirmedNew: 1, activated: 1,
    play: { matches: 2, players: 2, multiple: 1 },
    engaged: 2, previousEngaged: 1, retained: 1, repeat: 1, access: [
      { days: 1, signedIn: 1, engaged: 2 }, { days: 7, signedIn: 1, engaged: 2 }, { days: 30, signedIn: 2, engaged: 2 },
    ] });
  expect(totals.daily).toHaveLength(14);
  expect(totals.daily.at(-1)).toMatchObject({ day: new Date().toISOString().slice(0,10), actions: 4, engaged: 2, signups: 0 });
  expect(totals.daily.at(-2)).toMatchObject({ actions: 1, engaged: 1, signups: 1 });
  expect(totals.daily.at(-3)).toMatchObject({ actions: 0, engaged: 0, signups: 0 });
  expect(totals.features).toHaveLength(5);
  expect(totals.features[0]).toEqual({ feature: 'directMessages', actions: 2, previous: 0, players: 1 });
  expect(totals.features).toContainEqual({ feature: 'roundRobinScores', actions: 0, previous: 1, players: 0 });
  expect(JSON.stringify(totals)).not.toMatch(/@|private|92000000-/);
  expect((await usage(30)).daily).toHaveLength(60);
  expect((await usage(90)).daily).toHaveLength(180);
});
