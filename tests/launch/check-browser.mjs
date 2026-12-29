// Run after npm run build. Exercise the actual compiled SDK and route chunks.
// All requests are intercepted. No accounts, player data or live metrics.
import { chromium } from 'playwright-core';
import { readFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';

const base = 'https://pulsepb.com';
const rules = JSON.parse(readFileSync('firebase.json', 'utf8')).hosting.rewrites;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const errors = [];

async function fixture(storage = null, width = 375) {
  const page = await browser.newPage({
    viewport: { width, height: 810 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  page.setDefaultTimeout(12000);
  page.on('pageerror', e => errors.push(e.message));
  const calls = [];
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/rest/v1/rpc/record_launch_step') {
      if (route.request().method() === 'POST') calls.push(route.request().postDataJSON());
      return route.fulfill({ json: true });
    }
    if (url.origin !== base || route.request().method() !== 'GET') return route.abort();
    const pathname = route.request().isNavigationRequest()
      ? rules.find(r => [url.pathname, '**'].includes(r.source)).destination : url.pathname;
    if (!existsSync('dist' + pathname)) return route.abort();
    return route.fulfill({ path: 'dist' + pathname });
  });
  if (storage) await page.addInitScript(mode => {
    const deny = () => { throw new DOMException('Blocked in test', 'SecurityError'); };
    if (mode === 'denied') {
      for (const prop of ['localStorage','sessionStorage']) Object.defineProperty(window, prop, { get: deny });
    } else {
      const local = localStorage, original = Storage.prototype[mode];
      Storage.prototype[mode] = function(...args) {
        if (this === local) return deny();
        return original.apply(this, args);
      };
    }
  }, storage);
  return { page, calls };
}

try {
  for (const denial of ['denied', 'getItem', 'setItem']) {
    const { page, calls } = await fixture(denial);
    await page.goto(base);
    await page.locator('#hero-heading').waitFor();
    await page.goto(base + '/auth?mode=signup');
    await page.locator('#firstName').waitFor();
    await page.goto(base + '/skill-assessment');
    await page.getByRole('button', { name: 'Start assessment' }).click();
    await page.locator('.skill-storage-notice').waitFor();
    await page.locator('.skill-count-options button').first().waitFor();
    assert.equal(calls.length, 0);
    await page.close();
    console.log('Storage fallback passed', denial);
  }
  for (const [search, source, campaign] of [
    ['?utm_source=instagram&utm_campaign=pilot-a&extra=discard', 'instagram', 'pilot-a'],
    ['?utm_source=google&utm_campaign=p050', 'google', 'p050'],
    ['', 'direct', 'none'],
  ]) {
    const { page, calls } = await fixture();
    await page.goto(base + '/' + search);
    await page.getByRole('link', { name: 'Take my free assessment' }).click();
    await page.locator('.skill-start').waitFor();
    assert.equal(calls.length, 0);
    await page.getByRole('checkbox', { name: /Optional/ }).check();
    await page.getByRole('button', { name: 'Start assessment' }).click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('pulse.measurement.v1'))?.sent.includes('started'));
    await page.reload();
    await page.locator('.skill-count-options button').first().waitFor();
    assert.deepEqual(calls.map(c => c.p_step), ['landed','started']);
    for (const payload of calls) assert.deepEqual(payload, {
      p_visit: calls[0].p_visit, p_step: payload.p_step, p_source: source, p_campaign: campaign,
    });
    await page.goto(base + '/privacy');
    await page.getByRole('checkbox', { name: /Optional/ }).uncheck();
    assert.equal(await page.evaluate(() => localStorage.getItem('pulse.measurement.v1')), null);
    assert.equal(calls.length, 2);
    await page.close();
    console.log('First visit, consent and opt-out passed', source, campaign);
  }
  const { page: auth } = await fixture();
  const resets = [], failures = [];
  await auth.route('**/auth/v1/recover*', async route => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON();
      resets.push({ email: body.email, challenge: body.code_challenge_method, redirectTo: new URL(route.request().url()).searchParams.get('redirect_to') });
    }
    await route.fulfill({ status: resets.length === 1 ? 500 : 200, json: resets.length === 1 ? { message:'error' } : {} });
  });
  await auth.route('**/rest/v1/rpc/record_launch_failure', async route => {
    if (route.request().method() === 'POST') failures.push(route.request().postDataJSON());
    await route.fulfill({ status: 204 });
  });
  await auth.goto(base + '/auth?utm_campaign=discard');
  await auth.getByRole('button', { name: 'Forgot password?' }).click();
  await auth.locator('#email').fill('test@example.test');
  const sendLink = auth.getByRole('button', { name: 'Send Reset Link' });
  await sendLink.click();
  await auth.getByText(/couldn’t confirm the request/).waitFor();
  await sendLink.click();
  await auth.getByText('Check your inbox', { exact:true }).waitFor();
  assert.equal(await auth.getByRole('button', {name:/Resend in/}).isDisabled(), true);
  await auth.getByRole('button', { name:'Change email' }).click();
  assert.equal(await auth.locator('#email').inputValue(), 'test@example.test');
  await auth.getByRole('button', { name:'Back to sign in' }).click();
  await auth.getByRole('button', { name: 'Sign In', exact:true }).waitFor();
  assert.equal(resets.length, 2);
  assert.deepEqual(resets[1], { challenge: 's256', email: 'test@example.test', redirectTo: base + '/reset-password?confirm=1' });
  assert.equal(failures.length, 1);
  assert.deepEqual(failures[0], { p_kind:'reset', p_area:'account', p_version:failures[0].p_version });
  assert.match(failures[0].p_version, /^\d+\.\d+\.\d+$/);
  await auth.close();
  console.log('Password recovery failure, counter privacy and retry passed.');
  const { page } = await fixture(null, 320);
  for (const slug of ['demo','faq','players','pickleball-guide']) {
    await page.goto(base + '/' + slug);
    await page.locator('main').first().waitFor({ state: 'attached' });
    assert.equal(await page.locator('link[rel=canonical]').first().getAttribute('href'), base + '/' + slug);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  }
  await page.close();
  assert.deepEqual(errors, []);
  console.log('Public mobile layouts and metadata passed.');
} finally { await browser.close(); }
