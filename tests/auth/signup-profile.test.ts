import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { US_STATE_OPTIONS } from '@/lib/us-states';

const id = '10000000-2000-4000-a000-000000000001';
const other = '10000000-2000-4000-a000-000000000002';
const migration = readFileSync('supabase/migrations/20261231150000_player_signup_profile.sql', 'utf8');
const db = new PGlite();

beforeAll(async () => {
  await db.exec(`
    CREATE SCHEMA auth;
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb,raw_app_meta_data jsonb,deleted_at timestamptz);
    CREATE TABLE public.profiles(id uuid PRIMARY KEY, email text NOT NULL, first_name text, last_name text, full_name text NOT NULL,
      name_locked boolean DEFAULT false, state text, current_rating numeric DEFAULT 3.00, tutorial_completed boolean DEFAULT false);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.uid',true),'')::uuid $$;
    CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ SELECT 'authenticated'::text $$;
    CREATE FUNCTION public.pulse_has_required_mfa() RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('app.verified',true) = 'true' $$;
    ${migration}
    CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
  `);
}, 30000);
afterAll(async () => {
  await db.close();
});

it('maps all email signup states to profile codes, trims names and ignores privileged metadata', async () => {
  for (const { code, name } of US_STATE_OPTIONS) {
    const {
      rows: [{ player }],
    } = await db.query<{ player: string }>(
      `INSERT INTO auth.users
      VALUES (gen_random_uuid(), 'signup@example.test', $1, '{"provider":"email"}', NULL) RETURNING id AS player`,
      [
        JSON.stringify({
          first_name: '  Test ',
          last_name: ' Player ',
          full_name: 'Ignored',
          state: name,
          current_rating: 6,
          tutorial_completed: true,
        }),
      ]
    );
    const result = await db.query('SELECT * FROM profiles WHERE id=$1', [player]);
    expect(result.rows[0]).toEqual({
      id: player,
      email: 'signup@example.test',
      full_name: 'Test Player',
      first_name: 'Test',
      last_name: 'Player',
      name_locked: true,
      state: code,
      current_rating: '3.00',
      tutorial_completed: false,
    });
  }
});

it('keeps provider names editable and never copies arbitrary location text', async () => {
  await db.exec(`INSERT INTO auth.users VALUES
    ('${other}', 'provider@example.test','{"name":"Test Guest","first_name":"Test","last_name":"Guest","state":"not a state"}','{"provider":"google"}',NULL)`);
  expect(
    (await db.query('SELECT full_name, name_locked, state FROM profiles WHERE id=$1', [other])).rows
  ).toEqual([{ full_name: 'Test Guest', name_locked: false, state: null }]);
});

it('recovers a failed insert only for the verified caller, without overwriting a later edit', async () => {
  await db.exec(`
    ALTER TABLE profiles ADD CONSTRAINT simulate_failure CHECK (id <> '${id}');
    INSERT INTO auth.users VALUES ('${id}','retry@example.test','{"full_name":"Test Player","state":"ri"}','{"provider":"google"}',NULL);
    ALTER TABLE profiles DROP CONSTRAINT simulate_failure;
    SET app.uid = '${id}';
    SET ROLE anon;
  `);
  await expect(db.query('SELECT public.ensure_my_player_profile()')).rejects.toThrow(/permission denied/);
  await db.exec('RESET ROLE; SET ROLE authenticated;');
  await expect(db.query('SELECT public.ensure_my_player_profile()')).rejects.toThrow(/Verified sign-in/);
  await expect(db.query('SELECT private.insert_signup_profile(null,null,null,null)')).rejects.toThrow(
    /permission denied/
  );
  await db.exec(
    "RESET ROLE; SET app.verified='true'; SET ROLE authenticated; SELECT public.ensure_my_player_profile(); RESET ROLE;"
  );
  expect((await db.query('SELECT state, name_locked FROM profiles WHERE id=$1', [id])).rows).toEqual([
    { state: 'RI', name_locked: false },
  ]);
  await db.exec(`UPDATE profiles SET state=NULL,full_name='Edited' WHERE id='${id}';
    SET ROLE authenticated; SELECT public.ensure_my_player_profile(); RESET ROLE;`);
  expect((await db.query('SELECT state,full_name FROM profiles WHERE id=$1', [id])).rows).toEqual([
    { state: null, full_name: 'Edited' },
  ]);
});
