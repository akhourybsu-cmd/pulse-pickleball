// Run after npm run build. The real PULSE route chunks, router and Supabase SDK
// run against intercepted responses only. No provider requests or real sessions.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { chromium, webkit } from 'playwright-core';

const base = 'https://pulsepb.com';
const rules = JSON.parse(readFileSync('firebase.json', 'utf8')).hosting.rewrites;
const safari = process.env.ENGINE === 'webkit';
const browser = safari ? await webkit.launch({ executablePath: webkit.executablePath() }) : await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const user = { id: '12345678-1000-4000-8000-123456789001', email: 'player@example.test', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} };
const session = { user, access_token: 'fixture-access', refresh_token: 'fixture-refresh', expires_in: 3600, token_type: 'bearer' };
const button = (p, name) => p.getByRole('button', { name, exact: true });
const errors = [];

async function fixture(width, dark, options = {}) {
  const page = await browser.newPage({
    viewport: { width, height: width < 400 ? 720 : 850 }, isMobile: width < 600, hasTouch: width < 600,
    reducedMotion: 'reduce', colorScheme: dark ? 'dark' : 'light', serviceWorkers: 'block',
  });
  page.setDefaultTimeout(15_000);
  page.on('pageerror', e => errors.push(e.message));
  const calls = { resends: [], email: [], oauth: [], exchanges: 0, updates: 0, logout: 0 };
  if (dark) await page.addInitScript(() => localStorage.setItem('theme', 'dark'));
  if (options.blocked) await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Blocked', 'SecurityError'); } });
  });
  await page.route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    if (url.origin === base && req.method() === 'GET') {
      const file = req.isNavigationRequest() ? rules.find(r => [path, '**'].includes(r.source)).destination : path;
      if (!existsSync('dist' + file)) return route.abort();
      return route.fulfill({ path: 'dist' + file });
    }
    if (!url.hostname.endsWith('.supabase.co')) return route.abort();
    const reply = (json, status = 200) => route.fulfill({ status, json });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204 });
    if (path === '/auth/v1/authorize') {
      calls.oauth.push(url);
      const target = new URL(url.searchParams.get('redirect_to'));
      assert.equal(target.origin, base);
      target.searchParams.set(options.cancel ? 'error' : 'code', options.cancel ? 'access_denied' : 'fixture-code');
      // Treat the provider handoff as a separate document. Playwright follows
      // HTTP 302 chains outside the per-request fixture in some engines.
      return route.fulfill({ contentType: 'text/html', body: `<script>location.replace(${JSON.stringify(target.href)})</script>` });
    }
    if (path === '/auth/v1/resend') {
      calls.resends.push(req.postDataJSON().email);
      return reply({});
    }
    if (path === '/auth/v1/token') {
      if (options.unconfirmed) return reply({ error_code: 'email_not_confirmed', code:'email_not_confirmed', message:'Email not confirmed' }, 400);
      const body = req.postDataJSON();
      if (body.auth_code === 'fixture-code' && body.code_verifier) calls.exchanges++;
      return reply(session);
    }
    if (path === '/auth/v1/verify') {
      const { type, token_hash } = req.postDataJSON();
      calls.email.push({ type, token_hash });
      return options.expired ? reply({ code: 'otp_expired', message: 'Expired' }, 403) : reply(session);
    }
    if (path === '/auth/v1/user') {
      if (req.method() === 'PUT') {
        assert.equal(req.postDataJSON().password, 'local-fixture-2');
        calls.updates++;
      }
      return reply(user);
    }
    if (path === '/auth/v1/logout') {
      calls.logout++;
      return options.retryLogout && calls.logout === 1 ? reply({ message: 'Offline' }, 500) : route.fulfill({ status: 204 });
    }
    if (path === '/rest/v1/rpc/pulse_mfa_status') {
      return reply({ method: options.mfa ? 'authenticator' : 'none', verified: !options.mfa,
        userId: user.id, sessionId: options.changed ? 'new-session' : 'first-session' });
    }
    if (path === '/rest/v1/profiles') return reply({ id: user.id, player_state: 'active', tutorial_completed: true, display_name: 'Player' });
    return reply([]);
  });
  return { page, calls };
}

async function layout(page, label) {
  const viewport = page.viewportSize();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), viewport.width);
  if (process.env.ACCOUNT_SCREENSHOTS) await page.screenshot({
    path: process.env.ACCOUNT_SCREENSHOTS + '/' + label + '-' + viewport.width + '.png', fullPage: true,
  });
}

async function enterPassword(page) {
  await page.locator('#password').fill('local-fixture-2');
  await page.locator('#confirmPassword').fill('local-fixture-2');
  await button(page, 'Update password').click();
}

try {
  for (const [width, dark] of [[320, false], [390, true], [1366, false]]) {
    const options = { retryLogout: width === 390 };
    const { page, calls } = await fixture(width, dark, options);
    await page.goto(base + '/auth/confirm#type=recovery&token_hash=example');
    await button(page, 'Continue to reset').waitFor();
    assert.equal(page.url(), base + '/reset-password');
    assert.deepEqual(calls.email, []);
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')), dark);
    await layout(page, 'open');
    await button(page, 'Continue to reset').click();
    await page.locator('#password').waitFor();
    assert.deepEqual(calls.email, [{ type: 'recovery', token_hash: 'example' }]);
    if (width === 320) {
      await page.reload();
      await page.locator('#password').waitFor();
      assert.equal(calls.email.length, 1);
    }
    await layout(page, 'password');
    await page.locator('#password').fill('local-fixture-2');
    await page.locator('#confirmPassword').fill('local-fixture-no');
    await button(page, 'Update password').click();
    await page.getByText('The passwords don’t match.').waitFor();
    assert.equal(calls.updates, 0);
    await button(page, 'Show passwords').click();
    assert.equal(await page.locator('#confirmPassword').getAttribute('type'), 'text');
    await button(page, 'Hide passwords').click();
    await enterPassword(page);
    if (options.retryLogout) await button(page, 'Retry sign-out').click();
    await button(page, 'Sign in').waitFor();
    assert.equal(calls.updates, 1);
    assert.equal(calls.logout, options.retryLogout ? 2 : 1);
    await layout(page, 'success');
    await button(page, 'Sign in').click();
    await button(page, 'Continue with Google').waitFor();
    await page.close();
    console.log('Recovery, validation, update, sign-out and login passed', width);
  }
  for (const mode of ['expired','changed','mfa']) {
    const options = { [mode]: mode !== 'changed' };
    const { page, calls } = await fixture(375, true, options);
    await page.goto(base + '/auth/confirm#type=recovery&token_hash=fixture');
    await button(page, 'Continue to reset').click();
    if (mode === 'changed') {
      await page.locator('#password').waitFor();
      options.changed = true;
      await enterPassword(page);
    }
    if (mode === 'mfa') await page.getByRole('dialog').waitFor();
    else await button(page, 'Send Reset Link').waitFor();
    assert.equal(await page.locator('#password').count(), 0);
    assert.equal(calls.updates, 0);
    await page.close();
    console.log('Recovery guard passed', mode);
  }
  {
    const { page, calls } = await fixture(390, true, { unconfirmed: true });
    await page.goto(base + '/auth');
    await page.locator('#email').fill(user.email);
    await page.locator('#password').fill('local-fixture');
    await button(page, 'Sign In').click();
    await button(page, 'Resend email').click();
    await page.getByText(/If confirmation is still needed/).waitFor();
    assert.deepEqual(calls.resends, [user.email]);
    assert.equal(await page.locator('#password').inputValue(), '');
    assert.equal(page.url().includes('example'), false);
    await page.close();
    console.log('Unconfirmed sign-in and immediate resend passed');
  }
  for (const mode of ['signup','google','cancel','blocked']) {
    const { page, calls } = await fixture(375, false, { [mode]: true });
    const redirect = '/skill-assessment?save=12345678-1000-4000-8000-123456789002';
    const target = new URLSearchParams({ redirect });
    if (mode === 'signup') {
      await page.goto(base + '/auth/confirm?' + target + '#type=signup&token_hash=example');
      await button(page, 'Confirm email').waitFor();
      assert.deepEqual(calls.email, []);
      assert.equal(new URL(page.url()).hash, '');
      await button(page, 'Confirm email').click();
      await page.waitForURL(base + redirect);
      assert.deepEqual(calls.email, [{type:'signup',token_hash:'example'}]);
      await page.goto(base + '/players');
      await page.getByRole('link', { name: 'Find a game', exact: true }).waitFor();
      assert.equal(await page.locator('a[href^="/auth"]').count(), 0);
      assert.equal(await page.getByRole('link', { name: 'Record a match' }).getAttribute('href'), '/player/matches/new');
    } else {
      await page.goto(base + '/auth?' + target);
      await button(page, 'Continue with Google').click();
      await button(page, 'Agree and continue').click();
      if (mode === 'blocked') {
        await page.getByText(/Allow site storage/).waitFor();
        assert.equal(calls.oauth.length, 0);
      } else {
        if (mode === 'cancel') {
          await page.getByText(/Sign-in was cancelled/).waitFor();
          await button(page, 'Sign in again').click();
          await button(page, 'Continue with Google').waitFor();
        } else await page.waitForURL(base + redirect);
        assert.equal(calls.oauth.length, 1);
        assert.equal(calls.oauth[0].searchParams.get('provider'), 'google');
        assert.equal(calls.oauth[0].searchParams.get('code_challenge_method'), 's256');
        assert.equal(calls.exchanges, mode === 'cancel' ? 0 : 1);
      }
    }
    await page.close();
    console.log('Account handoff passed', mode);
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
