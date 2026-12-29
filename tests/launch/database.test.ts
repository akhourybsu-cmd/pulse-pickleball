import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, it, expect } from 'vitest';
import type { HealthSummary } from '@/lib/launchHealth';

let db: PGlite;
const visit = '33660000-0000-4000-8000-000000000001';
const player = '33660000-0000-4000-8000-000000000002';
const admin = '33660000-0000-4000-8000-000000000003';
const report = '33660000-0000-4000-8000-000000000004';
const subject = '33660000-0000-4000-8000-000000000005';
const setActor = async (actor: string, verified = true) => db.exec(`
  RESET ROLE;
  SELECT set_config('test.uid','${actor}',false), set_config('test.mfa','${verified}',false);
  SET ROLE ${actor ? 'authenticated' : 'anon'};
`);
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE SCHEMA auth;
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE TYPE public.app_role AS ENUM ('admin','player');
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid', true),'')::uuid $$;
    CREATE FUNCTION public.pulse_has_required_mfa() RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('test.mfa', true)::boolean $$;
    CREATE FUNCTION public.has_role(uuid, public.app_role) RETURNS boolean LANGUAGE sql AS $$ SELECT $1 IN ('${admin}','${subject}') AND $2='admin' $$;
    CREATE TABLE auth.users (id uuid, created_at timestamptz, email_confirmed_at timestamptz);
    CREATE TABLE public.email_send_log(created_at timestamptz, status text, recipient_email text, template_name text, metadata jsonb, message_id text);
    INSERT INTO public.email_send_log VALUES (now(),'bounced','private@example.test'), (now() - interval '1 day', 'failed','private@example.test');
    CREATE TABLE public.skill_assessment_attempts(player_id uuid, status text, completed_at timestamptz);
    CREATE TABLE public.message_reports (
      id uuid DEFAULT '${report}', reporter_id uuid, reported_user_id uuid, reason text, details text, message_id uuid,
      conversation_id uuid, status text DEFAULT 'open', reviewed_by uuid, reviewed_at timestamptz
    );
    GRANT ALL ON public.message_reports TO authenticated;
    ALTER TABLE public.message_reports ENABLE ROW LEVEL SECURITY;
    CREATE POLICY reporter ON public.message_reports FOR INSERT TO authenticated WITH CHECK (auth.uid() = reporter_id);
    CREATE POLICY viewer ON public.message_reports FOR SELECT TO authenticated USING (reporter_id=auth.uid() OR has_role(auth.uid(),'admin'));
    CREATE SCHEMA cron;
    CREATE FUNCTION cron.schedule(text,text,text) RETURNS bigint LANGUAGE sql AS $$ SELECT 1::bigint $$;
  `);
  for (const name of ['20261231120000_launch_health', '20261231121000_message_report_review', '20261231123000_auth_email_delivery']) {
    await db.exec(readFileSync('supabase/migrations/' + name + '.sql','utf8'));
  }
}, 30000);
afterAll(() => db?.close());
async function step(name: string, source = 'instagram', campaign = 'p001') {
  return (await db.query<{ ok: boolean }>('select record_launch_step($1,$2,$3,$4) ok', [visit, source, campaign, name])).rows[0].ok;
}
it('attributes only allowed codes, counts retries once and checks new accounts and saves against server records', async () => {
  await setActor('');
  expect(await step('landed', 'raw@example.test')).toBe(false);
  expect(await step('landed', 'instagram', 'p123.extra')).toBe(false);
  expect(await step('something')).toBe(false);
  expect(await step('landed')).toBe(true);
  expect(await step('started', 'facebook', 'pilot-b')).toBe(true);
  expect(await step('completed')).toBe(true);
  expect(await step('verified')).toBe(false);
  await db.exec("SELECT record_launch_failure('render','home','2.6.0'), record_launch_failure('discard me','home','2.6.0'), record_launch_failure('save','invalid?guest=none','2.6.0')");
  await expect(db.exec('SELECT * FROM pulse_metrics.visits')).rejects.toThrow(/permission denied/);
  await expect(db.exec('SELECT admin_launch_health()')).rejects.toThrow(/permission denied/);
  await db.exec(`RESET ROLE; INSERT INTO auth.users VALUES ('${player}', now()-interval '1 day', now());`);
  await setActor(player);
  await expect(db.exec('SELECT admin_launch_health()')).rejects.toThrow(/administrator/);
  expect(await step('verified')).toBe(false);
  expect(await step('saved')).toBe(false);
  await db.exec("RESET ROLE; UPDATE auth.users SET created_at = now(), email_confirmed_at = null");
  await setActor(player);
  expect(await step('verified')).toBe(false);
  await db.exec(`RESET ROLE; UPDATE auth.users SET email_confirmed_at=now();
    INSERT INTO skill_assessment_attempts VALUES ('${player}', 'completed', now());`);
  await setActor(player, false);
  expect(await step('verified')).toBe(false);
  expect(await step('saved')).toBe(false);
  await setActor(player);
  for (const name of ['verified','saved','verified','saved']) expect(await step(name)).toBe(true);
  await setActor(admin, false);
  await expect(db.exec('SELECT admin_launch_health()')).rejects.toThrow(/administrator/);
  await setActor(admin);
  const data = (await db.query<{ payload: HealthSummary }>('select admin_launch_health() payload')).rows[0].payload;
  expect(data).toEqual({ openReports: 0, latest: { area:'home', version:'2.6.0', kind:'render' }, campaigns: [{ source: 'instagram', campaign: 'p001', landed: 1, started: 1, completed: 1, verified: 1, saved: 1 }], email: { bounced: 1 }, authEmail: {}, failures: { render: 1 } });
  await db.exec("RESET ROLE; UPDATE pulse_metrics.visits SET first_seen = now()-interval '8 days'");
  expect(await step('started')).toBe(false);
  expect((await db.query("SELECT admin_launch_health()->'campaigns' AS rows")).rows).toEqual([{ rows: [] }]);
});
it('allows the chat insert, restricts review to a different verified admin and preserves the first decision', async () => {
  await setActor(player);
  await db.exec(`INSERT INTO message_reports(reporter_id,reported_user_id,reason,details,conversation_id,message_id)
    VALUES ('${player}','${subject}','Spam','Please review',null,null)`);
  const review = () => db.query('SELECT admin_review_message_report($1) ok', [report]);
  await expect(db.exec("UPDATE message_reports SET status='reviewed'")).rejects.toThrow(/permission denied/);
  await expect(review()).rejects.toThrow(/administrator/);
  await setActor(subject);
  expect((await db.query('SELECT * FROM message_reports')).rows).toEqual([]);
  expect((await review()).rows).toEqual([{ok:false}]);
  await setActor(admin,false);
  await expect(review()).rejects.toThrow(/administrator/);
  await setActor(admin);
  expect((await db.query("SELECT admin_launch_health(true)->'openReports' AS n")).rows).toEqual([{n:1}]);
  expect((await review()).rows).toEqual([{ok:true}]);
  expect((await review()).rows).toEqual([{ok:false}]);
  expect((await db.query('SELECT * FROM message_reports')).rows[0]).toMatchObject({status:'reviewed',reviewed_by:admin,reason:'Spam',details:'Please review'});
});

it('correlates delivery updates with the correct send without exposing recipients or counting retries', async () => {
  const event = `INSERT INTO public.email_send_log VALUES (now(),'delivered','private@example.test','system','{"provider":"resend","event_id":"event-1"}','first')`;
  await db.exec(`RESET ROLE; ${event};
    INSERT INTO public.email_send_log VALUES
      (now(),'sent','private@example.test','recovery',NULL,'first'),
      (now(),'sent','private@example.test','signup',NULL,'second'),
      (now(),'bounced','private@example.test','system',NULL,'second'),
      (now(),'delayed','private@example.test','system',NULL,'third'),
      (now(),'rate_limited','private@example.test','transactional',NULL,'other'),
      (now(),'failed','private@example.test','mfa',NULL,'fourth');`);
  await expect(db.exec(event)).rejects.toThrow(/unique/);
  await setActor(admin);
  const { rows } = await db.query<{ payload: HealthSummary }>('SELECT admin_launch_health() AS payload');
  expect(rows[0].payload.authEmail).toEqual({
    recovery: { accepted: 1, delivered: 1, failed: 0 },
    signup: { accepted: 1, delivered: 0, failed: 1 },
    mfa: { accepted: 0, delivered: 0, failed: 1 },
  });
  expect(JSON.stringify(rows)).not.toContain('private@example.test');
  expect(rows[0].payload.email).toMatchObject({ delivered: 1, delayed: 1, rate_limited: 1 });
  expect((await db.query("SELECT admin_launch_health(true)->'authEmail' AS counts")).rows).toEqual([{counts:{}}]);
});
