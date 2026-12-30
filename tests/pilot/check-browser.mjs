// Run after npm run build. Every browser request is intercepted locally.
// Production field bundle + owner components + real RPCs in disposable PostgreSQL.
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { chromium } from 'playwright-core';

const css = readdirSync('dist/assets').find((name) => /^index-.*\.css$/.test(name));
const owner = await build({
  write: false,
  bundle: true,
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env.PROD': 'false' },
  alias: { '@': process.cwd() + '/src' },
  plugins: [
    {
      name: 'isolated-pilot',
      setup(b) {
        b.onResolve({ filter: /^@\/(integrations\/supabase\/client|hooks\/useAuthState)$/ }, (a) => ({
          path: a.path,
          namespace: 'owner',
        }));
        b.onLoad({ filter: /.*/, namespace: 'owner' }, () => ({
          contents: `
      export const useAuthState=()=>({user:{id:'owner-fixture'}});
      export const supabase={rpc:(name,args)=>window.ownerCommand(name,args)};
    `,
        }));
        b.onResolve({ filter: /\?(url|raw)$/ }, (a) => ({ path: a.path, namespace: 'docs' }));
        b.onLoad({ filter: /.*/, namespace: 'docs' }, (a) => ({
          loader: 'text',
          contents: a.path.endsWith('?raw')
            ? readFileSync('docs/assessment-v4/V4-item-crosswalk.csv', 'utf8')
            : 'blank',
        }));
      },
    },
  ],
  stdin: {
    resolveDir: process.cwd(),
    loader: 'jsx',
    contents: `
    import {createRoot} from 'react-dom/client';
    import {MemoryRouter} from 'react-router-dom';
    import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
    import {ThemeProvider} from 'next-themes';
    import Pilot from '@/pages/AdminAssessmentPilot';
    createRoot(document.getElementById('root')).render(<QueryClientProvider client={new QueryClient()}><ThemeProvider attribute="class" defaultTheme="light"><MemoryRouter initialEntries={['/admin/assessment-pilot']}><Pilot/></MemoryRouter></ThemeProvider></QueryClientProvider>);
  `,
  },
});
const db = new PGlite();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  headless: true,
});
const problems = [];
const local = 'http://127.0.0.1:9230';
const shots = process.env.PILOT_SHOTS;
const snap = async (page, name) => {
  assert(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    name + ' overflow'
  );
  if (shots) await page.screenshot({ path: shots + '/' + name + '.png', fullPage: true });
};
const click = async (page, name) => page.getByRole('button', { name, exact: true }).click();
const wait = async (page, text) => page.getByText(text, { exact: true }).first().waitFor();
let dropAck = false;
async function screen(width = 360) {
  const page = await browser.newPage({ viewport: { width, height: 820 }, serviceWorkers: 'block' });
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.route('**/*', async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      path = url.pathname;
    if (path === '/rest/v1/rpc/field_pilot_v4') {
      assert.equal(req.method(), 'POST');
      assert.equal(req.headers()['authorization'], undefined);
      assert.equal(req.headers()['referer'], undefined);
      const { p_key, p_ticket, p_version, p_body, p_seal } = req.postDataJSON();
      try {
        const { rows } = await db.query('select public.field_pilot_v4($1,$2,$3,$4,$5) result', [
          p_key,
          p_ticket,
          p_version ?? null,
          JSON.stringify(p_body) ?? null,
          !!p_seal,
        ]);
        if (dropAck && p_body) {
          dropAck = false;
          return route.abort();
        }
        return route.fulfill({ json: rows[0].result, headers: { 'Access-Control-Allow-Origin': '*' } });
      } catch (err) {
        if (err.code !== '42501') problems.push(err.message);
        return route.fulfill({
          status: err.code === '42501' ? 403 : 400,
          json: {},
          headers: { 'Access-Control-Allow-Origin': '*' },
        });
      }
    }
    if (url.origin === local) {
      if (path === '/admin/assessment-pilot')
        return route.fulfill({
          contentType: 'text/html',
          body: `<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/${css}"></head><body><div id="root"></div><script src="/owner.js"></script></body></html>`,
        });
      if (path === '/owner.js')
        return route.fulfill({ contentType: 'text/javascript', body: owner.outputFiles[0].text });
      if (path === '/courtside-v4') return route.fulfill({ path: 'dist/index.html' });
      if (path.startsWith('/assets/') || path.startsWith('/fonts/') || path.startsWith('/pulse-'))
        return route.fulfill({ path: 'dist' + path });
    }
    if (url.hostname.endsWith('supabase.co')) problems.push('unexpected ' + path);
    return route.abort();
  });
  return page;
}
try {
  await db.exec(`
   create role anon; create role authenticated;
   create function public.is_platform_superadmin() returns boolean language sql as $$select true$$;
   create schema cron;
   create function cron.schedule(text,text,text) returns integer language sql as $$select 1$$;
   ${readFileSync('supabase/migrations/20261231140000_assessment_v4_pilot.sql', 'utf8')}
 `);
  const page = await screen();
  await page.exposeFunction('ownerCommand', async (name, { p_action, p_code, p_args }) => {
    assert.equal(name, 'admin_pilot_v4');
    const res = await db.query('select public.admin_pilot_v4($1,$2,$3) result', [
      p_action,
      p_code ?? null,
      JSON.stringify(p_args ?? {}),
    ]);
    return { data: res.rows[0].result };
  });
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text) => {
          window.testLink = text;
        },
      },
    })
  );
  await page.goto(local + '/admin/assessment-pilot');
  await wait(page, 'Site A');
  await snap(page, 'packets');
  await click(page, 'Site A P01 Available');
  await snap(page, 'plan');
  await page.getByRole('checkbox').check();
  await click(page, 'Open visit 1');
  await wait(page, 'Private baseline');
  await snap(page, 'baseline');
  async function invite(index, width) {
    const p = await screen(width);
    await page.getByRole('button', { name: 'Create link', exact: true }).nth(index).click();
    await click(page, 'Copy private link');
    const url = await page.evaluate(() => window.testLink);
    assert(url.startsWith(local + '/courtside-v4#'));
    await page.keyboard.press('Escape');
    await p.goto(url);
    await click(p, 'Open private sheet');
    assert(!p.url().includes('#'));
    return p;
  }
  const player = await invite(0, 340);
  await wait(player, 'Confirm answer');
  await snap(player, 'question');
  await click(player, '8');
  await click(player, 'Confirm answer');
  await click(player, 'Back');
  assert.equal(await player.locator('[aria-pressed=true]').last().innerText(), '8');
  for (let i = 0; i < 48; i++) {
    if (await player.getByText('Ready to submit?').count()) break;
    await player.getByRole('button', { name: '8', exact: true }).evaluate((el) => el.click());
    await player.getByRole('button', { name: 'Confirm answer', exact: true }).evaluate((el) => el.click());
  }
  await click(player, 'Seal my answers');
  await wait(player, 'Sheet sealed');
  await click(page, 'Refresh · every 15s');
  await wait(page, 'Sealed');
  const a = await invite(0, 360),
    b = await invite(0, 390);
  for (const p of [a, b]) await wait(p, 'Next rally');
  await snap(a, 'coach');
  await click(b, 'Switch color mode');
  await snap(b, 'coach-dark');
  dropAck = true;
  await click(a, 'Success');
  await wait(a, 'Retry save');
  await click(a, 'Next rally');
  await click(a, 'Failure');
  await click(a, 'Retry save');
  await wait(a, 'Connected · saved');
  await a.reload();
  await click(a, 'Resume this tab');
  await wait(a, 'Next rally');
  assert.equal(await a.getByText('Remove', { exact: true }).count(), 2);
  assert.equal(await b.getByText('Remove', { exact: true }).count(), 0);
  for (const p of [a, b]) {
    for (let i = p === a ? 3 : 1; i <= 10; i++) {
      await p.getByLabel('Rally', { exact: true }).fill(String(i));
      await click(p, i === 2 || i === 6 || (i === 9 && p === b) ? 'Failure' : 'Success');
    }
    await click(p, 'Review & seal');
    for (const [key, state] of [
      ['RT0', 'NONE'],
      ['TD0', 'CUT'],
      ['SV1', 'OFF'],
    ])
      await p.getByLabel(key + ' status').selectOption(state);
    await p.getByRole('checkbox').check();
    await snap(p, p === a ? 'seal' : 'seal-dark');
    await click(p, 'Seal observations');
    await wait(p, 'Sheet sealed');
  }
  await click(page, 'Refresh · every 15s');
  await wait(page, 'Prepare visit 2');
  await db.exec("update pilot_v4.packets set started=now()-interval '8 days'");
  await click(page, 'Refresh · every 15s');
  await page.getByText(/Day 8 since/).waitFor();
  await page.getByLabel('Return conditions').selectOption('Stable');
  await page.getByRole('checkbox').check();
  await click(page, 'Open visit 2');
  const repeat = await invite(0, 360);
  for (let i = 0; i < 48; i++) {
    if (await repeat.getByText('Ready to submit?').count()) break;
    await repeat.getByRole('button', { name: '7', exact: true }).evaluate((el) => el.click());
    await repeat.getByRole('button', { name: 'Confirm answer', exact: true }).evaluate((el) => el.click());
  }
  await click(repeat, 'Seal my answers');
  await wait(repeat, 'Sheet sealed');
  await click(page, 'Refresh · every 15s');
  for (let observer = 0; observer < 2; observer++) {
    const phone = await invite(0, 360);
    for (let i = 1; i <= 5; i++) {
      await phone.getByLabel('Rally', { exact: true }).fill(String(i));
      await click(phone, i === 2 ? 'Failure' : 'Success');
    }
    await click(phone, 'Review & seal');
    for (const key of ['RT0', 'TD0', 'SV1']) await phone.getByLabel(key + ' status').selectOption('NONE');
    await phone.getByRole('checkbox').check();
    await click(phone, 'Seal observations');
    await wait(phone, 'Sheet sealed');
    await click(page, 'Refresh · every 15s');
  }
  await wait(page, 'Visit 2 · Stable · Closed');
  await click(page, 'Comparisons');
  await wait(page, 'Do coaches agree?');
  assert((await page.getByRole('row').filter({ hasText: 'Self repeat Δ' }).innerText()).includes('-10.0'));
  await snap(page, 'comparison');
  await page.setViewportSize({ width: 1340, height: 900 });
  await page.getByTitle('Switch to dark mode').click();
  await snap(page, 'desktop');
  await click(page, 'Players');
  await wait(page, 'Player comparisons');
  await snap(page, 'player');
  await page.locator('summary').filter({ hasText: 'SV0' }).click();
  await wait(page, 'Visit 1 · A PLAY · B PLAY');
  assert((await page.locator('body').innerText()).includes('8/10 · 80.0%'));
  await page.setViewportSize({ width: 340, height: 740 });
  await snap(page, 'mobile-ledger');
  await click(page, 'Items');
  await wait(page, 'All 64 situations');
  await snap(page, 'items');
  await click(page, 'Groups');
  await page.getByLabel('Group results by').selectOption('Band');
  await snap(page, 'groups');
  await page.getByRole('button', { name: 'Packets', exact: true }).first().click();
  await click(page, 'Site A P01 Closed');
  await click(page, 'Withdraw & erase packet');
  await page.getByRole('textbox').fill('P01');
  await click(page, 'Erase this packet');
  await wait(page, 'This packet has been removed. Its code stays retired.');
  assert.equal((await db.query('select * from pilot_v4.sheets')).rows.length, 0);
  assert.deepEqual(problems, []);
  console.log(
    'Owner, private form, both coaches, retry, reload, comparison, withdrawal and viewport checks passed'
  );
} finally {
  if (problems.length) console.log(problems.slice(0, 3));
  await browser.close();
  await db.close();
}
