// Local component fixture. No live credentials, messages, administrative
// actions or install prompts. Use the styles from npm run build.
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { readdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const css = readdirSync('dist/assets').find(name => /^index-.*\.css$/.test(name));
const fixture = await build({
  write: false,
  bundle: true,
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  alias: { '@': process.cwd() + '/src' },
  plugins: [{
    name: 'launch-fixture',
    setup(builder) {
      builder.onResolve({ filter: /^@\/(integrations\/supabase\/client|hooks\/useAuthState)$/ }, args =>
        ({ path: args.path, namespace: 'fixture' }));
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: `
        export const useAuthState = () => ({ user: { id: 'reviewer' } });
        const rows = [{id:'first',reason:'Spam',details:'A duplicate invitation',created_at:'2026-12-26T12:00:00Z',reported_user_id:'12345678-1000-4000-8000-123456789001'}];
        const query = { select:()=>query, eq:()=>query, order:()=>query, limit:()=>query, abortSignal:async()=>({data:[...rows], count:rows.length}) };
        export const supabase = {
          from: () => query,
          rpc: (name, args) => {
            if (name === 'admin_review_message_report') {
              window.reviews.push(args.p_report);
              if (window.offline) return Promise.reject(new Error('Offline'));
              rows.pop();
              return {data:true};
            }
            return {abortSignal:async()=>({data:{openReports:1,latest:{area:'home',version:'2.6.0',kind:'render'},email:{failed:1, sent:3, delivered:2, delayed:1},authEmail:{recovery:{accepted:3,delivered:2,failed:1}},failures:{render:1}, campaigns:[{ source:'instagram', campaign:'pilot-a', landed:5, started:4, completed:3, verified:2, saved:1 }]}})};
          }
        };
      ` }));
    },
  }],
  stdin: { loader: 'jsx', resolveDir: process.cwd(), contents: `
    import { createRoot } from 'react-dom/client';
    import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
    import { LaunchHealth } from '@/components/admin/LaunchHealth';
    import { MessageReportQueue } from '@/components/admin/MessageReportQueue';
    import { InstallAppButton } from '@/components/InstallAppButton';
    window.reviews = [];
    window.offline = true;
    createRoot(document.getElementById('root')).render(
      <QueryClientProvider client={new QueryClient()}>
        <main className="space-y-6 p-4"><MessageReportQueue/><LaunchHealth/><InstallAppButton/></main>
      </QueryClientProvider>
    );
  ` },
});
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  for (const width of [320, 390, 1366]) {
    const page = await browser.newPage({ viewport: { width, height: 820 }, userAgent: width < 600 ? 'Mobile iPhone' : 'Desktop' });
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', request => request.abort());
    await page.setContent('<!doctype html><html lang="en"><head><title>Local launch check</title></head><body><div id="root"></div></body></html>');
    await page.addStyleTag({ path: 'dist/assets/' + css });
    await page.addScriptTag({ content: fixture.outputFiles[0].text });
    await page.getByText('instagram · pilot-a').waitFor();
    await page.getByRole('heading',{ name:'Password reset' }).waitFor();
    await page.getByText(/Spam ·/).click();
    await page.getByText('A duplicate invitation').waitFor();
    await page.getByText('How to tag an assessment link').click();
    for (const dark of [false,true]) {
      await page.evaluate(d => document.documentElement.classList.toggle('dark', d), dark);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      if (process.env.LAUNCH_SCREENSHOTS) await page.screenshot({ path: process.env.LAUNCH_SCREENSHOTS + '/health-' + width + '-' + dark + '.png', fullPage: true });
    }
    const review = page.getByRole('button', { name:'Mark reviewed' });
    await review.click();
    await page.waitForFunction(() => window.reviews.length === 1);
    await page.evaluate(() => { window.offline = false; });
    await review.click();
    await page.getByText('No open reports.').waitFor();
    assert.deepEqual(await page.evaluate(() => window.reviews), ['first','first']);
    assert.equal(await page.getByRole('dialog').count(), 0);
    if (width < 600) {
      await page.getByText('Add PULSE to home screen').click();
      await page.getByRole('dialog').getByText(/Safari/).waitFor();
      await page.getByRole('button', {name:'Done'}).click();
    }
    assert.deepEqual(errors, []);
    await page.close();
    console.log('Admin metrics, review retry, layout and installation passed', width);
  }
} finally { await browser.close(); }
