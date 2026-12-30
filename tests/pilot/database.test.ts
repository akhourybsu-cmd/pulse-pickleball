import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, it, expect } from 'vitest';

const db = new PGlite();
const migration = readFileSync('supabase/migrations/20261231140000_assessment_v4_pilot.sql', 'utf8');
const enrollment = { context: 'Open', focus: [0, 1, 6, 48], consent: true };
const code = (letter: string) => letter.repeat(64);
async function query(sql: string, args: unknown[]) {
  return (await db.query<{ result: Record<string, unknown> }>(sql, args)).rows[0].result;
}
async function admin(action: string, id = 1, args = {}) {
  await db.exec('RESET ROLE; SET ROLE authenticated');
  return query('select public.admin_pilot_v4($1,$2,$3) result', [action, id, JSON.stringify(args)]);
}
async function issue(id: number, lane: string, visit = 1) {
  return (await admin('issue', id, { lane, visit })).ticket as string;
}
async function field(k: string, ticket?: string, version?: number, body?: unknown, seal = false) {
  await db.exec('RESET ROLE; SET ROLE anon');
  return query('select public.field_pilot_v4($1,$2,$3,$4,$5) result', [
    code(k),
    ticket ?? null,
    version ?? null,
    JSON.stringify(body) ?? null,
    seal,
  ]);
}
const unsure = { answers: Array.from({ length: 16 }, (_, i) => [i, -1]), stopped: false };
const rows = [
  ['PLAY', [[1, 2, 3, 'S', 0, 0]]],
  ['CUT', []],
  ['NONE', []],
  ['OFF', []],
];
beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated;
    create function public.is_platform_superadmin() returns boolean language sql as $$select current_setting('test.owner', true)='yes'$$;
    create schema cron;
    create function cron.schedule(text,text,text) returns integer language sql as $$select 1$$;
    ${migration}
  `);
}, 30000);
afterAll(async () => {
  await db.close();
});
it('requires a verified owner, permission and four distinct locked items', async () => {
  await expect(admin('list')).rejects.toMatchObject({ code: '42501' });
  await db.exec('RESET ROLE; SET ROLE anon');
  await expect(db.exec("select public.admin_pilot_v4('list')")).rejects.toMatchObject({ code: '42501' });
  await db.exec("reset role; set test.owner='yes'");
  for (const args of [
    { consent: false },
    { focus: [1, 2, 2, 4] },
    { focus: [0, 1, 2, 64] },
    { context: 'unstructured' },
  ])
    await expect(admin('enroll', 1, { ...enrollment, ...args })).rejects.toThrow();
  await admin('enroll', 1, enrollment);
  await expect(db.exec('select * from pilot_v4.packets')).rejects.toMatchObject({ code: '42501' });
  await expect(issue(1, 'A')).rejects.toThrow('private assessment');
  await expect(admin('return', 1, { state: 'ABS' })).rejects.toThrow('Finish');
});
it('isolates links, rejects personal text and incomplete answers, locks the submitted baseline', async () => {
  const ticket = await issue(1, 'P');
  expect(await field('a', ticket)).toMatchObject({ code: 1, lane: 'P', focus: null, body: null });
  await expect(db.exec('select * from pilot_v4.sheets')).rejects.toMatchObject({ code: '42501' });
  await expect(field('b', ticket)).rejects.toMatchObject({ code: '42501' });
  for (const payload of [
    { ...unsure, name: 'text' },
    { ...unsure, answers: [[0, 0]] },
    { ...unsure, answers: [[0, 'abc']] },
    rows,
  ])
    await expect(field('a', undefined, 0, payload, true)).rejects.toThrow();
  expect(await field('a', undefined, 0, unsure, true)).toEqual({ sealed: true });
  expect(await field('a', undefined, 0, {}, true)).toEqual({ sealed: true });
});
it('only reveals own draft, rejects bad calls, stale saves and overwrites, handles link replacement', async () => {
  const a = await issue(1, 'A'),
    b = await issue(1, 'B');
  await field('b', a);
  for (const corrupt of [
    [1, 2, 3, 'name', 0, 0],
    [1, 0, 2, 'S', 0, 0],
    [1, 2, 3, 'I', 0, 0],
    [1, 1, 1, 'F', 1, 2, 'text'],
  ])
    await expect(field('b', undefined, 0, [['PLAY', [corrupt]], ...rows.slice(1)])).rejects.toThrow();
  await expect(
    field('b', undefined, 0, [['PLAY', Array(2).fill([1, 1, 1, 'S', 0, 0])], ...rows.slice(1)])
  ).rejects.toThrow();
  expect(await field('b', undefined, 0, rows)).toMatchObject({ body: rows, revision: 1 });
  expect(await field('b', undefined, 0, rows)).toMatchObject({ revision: 1 });
  await expect(field('b', undefined, 0, rows, true)).rejects.toMatchObject({ code: '40001' });
  expect(await field('c', b)).toMatchObject({ body: null, lane: 'B', focus: enrollment.focus });
  await admin('revoke', 1, { lane: 'A', visit: 1 });
  await expect(field('b')).rejects.toMatchObject({ code: '42501' });
  await expect(admin('close', 1, { visit: 1, state: 'ABS' })).rejects.toThrow('Seal');
  expect(await field('d', await issue(1, 'A'))).toMatchObject({ body: rows });
  await field('d', undefined, 1, rows, true);
  await expect(issue(1, 'A')).rejects.toThrow('closed');
  await field('c', undefined, 0, rows, true);
  const list = await admin('list');
  expect(JSON.stringify(list)).not.toMatch(/ticket|device/);
  expect(list.packets).toMatchObject([
    { code: 1, sheets: [{ body: rows }, { body: rows }, { body: unsure }] },
  ]);
});
it('enforces repeat timing and consent, deletes withdrawn data, and blocks reuse', async () => {
  await expect(admin('return', 1, { state: 'Stable', consent: true })).rejects.toThrow('7 to 14');
  await expect(admin('return', 1, { state: 'Changed' })).rejects.toThrow();
  await admin('return', 1, { state: 'Missed', consent: true });
  const ticket = await issue(1, 'B', 2);
  await admin('withdraw');
  expect(await admin('list')).toEqual({ used: [1], packets: [] });
  await expect(field('e', ticket)).rejects.toThrow();
  await expect(admin('enroll', 1, enrollment)).rejects.toThrow();
  await db.exec('reset role');
  expect((await db.query('select * from pilot_v4.sheets')).rows).toHaveLength(0);
});
it('enforces access expiry and the retention deadline without waiting for cron', async () => {
  await admin('enroll', 2, enrollment);
  const t = await issue(2, 'P');
  await db.exec("reset role; update pilot_v4.sheets set until_at=now()-interval '1 second'");
  await expect(field('f', t)).rejects.toThrow();
  const fresh = await issue(2, 'P');
  await db.exec('reset role; update pilot_v4.packets set expires=now()');
  await expect(field('f', fresh)).rejects.toThrow();
  expect((await admin('list')).packets).toEqual([]);
});

it('supports a second consenting visit, blocks ineligible scores and discards a stopped retake', async () => {
  await admin('enroll', 3, enrollment);
  await field('1', await issue(3, 'P'), 0, unsure, true);
  const t = await issue(3, 'A');
  const payload = (us: number, them: number) => [...rows.slice(0, 3), ['PLAY', [[1, 2, 1, 'S', us, them]]]];
  await expect(field('2', t, 0, payload(9, 9), true)).rejects.toThrow('Score');
  await field('2', t, 0, payload(10, 7), true);
  await field('3', await issue(3, 'B'), 0, rows, true);
  await db.exec("reset role; update pilot_v4.packets set started=now()-interval '8 days' where code=3");
  await admin('return', 3, { state: 'Stable', consent: true });
  await expect(issue(3, 'A', 2)).rejects.toThrow();
  await field('4', await issue(3, 'P', 2), 0, { answers: [[0, 8]], stopped: true }, true);
  await field('5', await issue(3, 'A', 2), 0, rows, true);
  await admin('close', 3, { state: 'ABS', visit: 2 });
  expect((await admin('list')).packets).toMatchObject([
    {
      code: 3,
      sheets: [{}, {}, {}, { body: rows }, { body: { missing: 'ABS' } }, { body: { missing: 'Missed' } }],
    },
  ]);
});
