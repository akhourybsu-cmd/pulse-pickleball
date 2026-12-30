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
    viewport: { width, height: 810 }, isMobile: width < 768, hasTouch: width < 768, reducedMotion: 'reduce', serviceWorkers: 'block',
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

async function checkPlayerSignup() {
  const { page, calls } = await fixture(null, 375);
  await page.addInitScript(() => Object.defineProperty(navigator, 'userAgent', { value: 'Instagram 300.0' }));
  const callbacks = [];
  const submissions = [];
  await page.route('**/auth/v1/signup*', route => {
    if (route.request().method() === 'POST') {
      if (!submissions.length) {
        submissions.push(route.request().postDataJSON().data);
        return route.fulfill({ status: 422, json: { error_code: 'weak_password', message: 'Fixture rejection' } });
      }
      callbacks.push(new URL(route.request().url()).searchParams.get('redirect_to'));
      submissions.push(route.request().postDataJSON().data);
    }
    return route.fulfill({ json: { id: '12345678-1000-4000-8000-123456789012', email: 'local@example.test' } });
  });
  await page.goto(base + '/players?utm_source=instagram&utm_campaign=signup');
  await page.locator('#player-heading').waitFor();
  // Browsing the homepage before signing up should preserve the original
  // campaign in memory, with no persistent data before the player opts in.
  await page.getByRole('button', { name: 'Open navigation menu' }).click();
  await page.getByRole('dialog').getByRole('link', { name: 'The app', exact: true }).click();
  await page.waitForURL(base + '/#features');
  await page.waitForFunction(() => {
    const section = document.getElementById('features');
    return section && Math.abs(section.getBoundingClientRect().top) < 120;
  });
  await page.getByRole('link', { name: 'For players', exact: true }).click();
  await page.locator('#player-heading').waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('pulse.measurement.v1')), null);
  await page.getByRole('button', { name: 'Next feature' }).click();
  await page.getByRole('button', { name: 'Enlarge friends screenshot' }).click();
  await page.getByRole('dialog').waitFor();
  await page.getByRole('dialog').locator('img').evaluate(img => img.decode());
  await page.keyboard.press('Escape');
  await page.locator('.mkt-hero').getByRole('link', { name: 'Create your free account' }).click();
  await page.locator('#firstName').waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),375);
  if (process.env.ACCOUNT_SCREENSHOTS) await page.screenshot({ path:process.env.ACCOUNT_SCREENSHOTS+'/signup-375.png',fullPage:true });
  assert.equal(calls.length, 0);
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await page.getByText(/Google may block sign-in/).waitFor();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.locator('#firstName').fill('  Test  ');
  await page.locator('#lastName').fill(' Player ');
  await page.locator('#email').fill('local@example.test');
  await page.locator('#confirmEmail').fill('different@example.test');
  await page.locator('#password').fill('local-fixture');
  await page.getByRole('button', { name: 'Show password', exact: true }).click();
  assert.equal(await page.locator('#password').getAttribute('type'), 'text');
  assert.equal(await page.locator('#confirmPassword').getAttribute('type'), 'password');
  await page.getByRole('button', { name: 'Hide password', exact: true }).click();
  await page.locator('#confirmPassword').fill('other-fixture');
  const signup = page.getByRole('button', { name: 'Sign Up', exact: true });
  await signup.click();
  await page.locator('#state-error').waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'state');
  await page.locator('#state').click();
  await page.getByRole('option', { name: 'Massachusetts', exact: true }).click();
  await signup.click();
  await page.locator('#confirmEmail-error').waitFor();
  await page.locator('#confirmEmail').fill('local@example.test');
  await signup.click();
  await page.locator('#confirmPassword-error').waitFor();
  await page.locator('#confirmPassword').fill('local-fixture');
  await signup.click();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'tosAccepted');
  assert.deepEqual(callbacks, []);
  assert.equal(calls.length, 0);
  await page.locator('#tosAccepted').check();
  await page.getByRole('checkbox', { name: /Optional/ }).check();
  await signup.click();
  await page.getByText(/Choose a stronger password/).waitFor();
  assert.equal(await page.locator('#email').inputValue(), 'local@example.test');
  assert.equal(await page.locator('#tosAccepted').isChecked(), true);
  assert.equal(await page.locator('#lastName').inputValue(), ' Player ');
  await page.locator('#password').fill('another-local-fixture-2');
  await page.locator('#confirmPassword').fill('another-local-fixture-2');
  await signup.click();
  await page.getByText('Check your inbox', { exact: true }).waitFor();
  assert.deepEqual(callbacks, [base + '/auth?confirm=1']);
  const metadata = { first_name: 'Test', last_name: 'Player', full_name: 'Test Player', state: 'Massachusetts' };
  assert.deepEqual(submissions, [metadata, metadata]);
  assert.equal(await page.locator('#password').inputValue(), '');
  assert.deepEqual(calls, [{ p_visit: calls[0].p_visit, p_step: 'landed', p_campaign: 'signup', p_source: 'instagram' }]);
  await page.close();
  console.log('Player tour, signup validation, opt-in and confirmation passed.');
}

async function checkPlayerInvites() {
  const { page, calls } = await fixture(null, 320);
  const event = '12345678-1000-4000-8000-123456789012';
  const previews = [];
  await page.route('**/rest/v1/rpc/preview_round_robin_by_code', route => {
    if (route.request().method() !== 'POST') return route.fulfill({ status: 204 });
    previews.push(route.request().postDataJSON());
    if (previews.length === 1) return route.fulfill({ status: 400, json: { code: '02000', message: 'Invalid invite code' } });
    if (previews.length === 2) return route.fulfill({ status: 400, json: { message: 'Connection lost' } });
    return route.fulfill({ json: [{ event_id: event }] });
  });
  await page.route('**/rest/v1/rpc/get_round_robin_entry', route => route.fulfill({ json: {
    event_id: event, name: 'Sample game', date: '2027-05-01', status: 'draft', format: 'open',
    organizer_name: 'Demo host', registration_mode: 'invite_only', confirmed_count: 4, max_players: 8,
    num_courts: 1, num_rounds: 4, waitlisted_count: 0,
  } }));
  await page.goto(base);
  await page.getByRole('button', { name: 'Open navigation menu' }).click();
  await page.getByRole('dialog').getByRole('link', { name: 'Create your free account' }).waitFor();
  await page.getByRole('dialog').getByRole('link', { name: 'Have an invite?' }).click();
  await page.waitForURL(base + '/players#invite');
  const input = page.locator('#player-invite');
  const open = page.getByRole('button', { name: 'Open invite' });
  await input.waitFor();
  await page.waitForFunction(() => {
    const box = document.querySelector('#player-invite').getBoundingClientRect();
    return box.top > 60 && box.bottom < window.innerHeight;
  });
  assert.equal(await input.evaluate(el => el === document.activeElement), false);
  await input.fill('https://example.test/player/leagues/join/TEST');
  await open.click();
  await page.locator('#invite-error').waitFor();
  await input.fill('abc-123');
  await open.click();
  await page.getByText('Choose what this code is for.').waitFor();
  assert.equal(previews.length, 0);
  await page.locator('#invite label span').filter({ hasText: 'Round robin' }).click();
  await open.click();
  await page.getByText(/couldn’t find that round robin/).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  await open.click();
  await page.getByText(/couldn’t reach the event/).waitFor();
  await open.click();
  const path = '/round-robin/' + event + '?invite=ABC-123';
  await page.waitForURL(base + path);
  await page.getByRole('button', { name: 'Create a free account' }).click();
  await page.locator('#firstName').waitFor();
  const params = new URL(page.url()).searchParams;
  assert.equal(params.get('redirect'), path);
  assert.equal(params.get('mode'), 'signup');
  await page.getByRole('link', { name: 'Back to event' }).click();
  await page.waitForURL(base + path);
  assert.deepEqual(previews, Array(3).fill({ p_code: 'ABC-123' }));
  assert.equal(calls.length, 0);
  await page.close();
  console.log('Mobile menu, private invite, recovery and event signup handoff passed.');

  const { page: desktop } = await fixture(null, 1366);
  const league = '/player/leagues/join/Cup_1';
  await desktop.route('**/rest/v1/rpc/find_league_by_invite_code', route =>
    route.fulfill({ json: [{ id: event, name: 'Sample league', league_type: 'doubles', visibility: 'private', registration_open: true }] }));
  await desktop.goto(base + '/players');
  await desktop.locator('#player-invite').fill('Join us! ' + base + league + '?utm_source=email');
  await desktop.getByRole('button', { name: 'Open invite' }).click();
  await desktop.waitForURL(base + league);
  await desktop.getByRole('button', { name: 'Create an account' }).click();
  await desktop.locator('#firstName').waitFor();
  for (const pair of [['email','confirmEmail'],['password','confirmPassword']]) {
    const [a,b] = await Promise.all(pair.map(id=>desktop.locator('#'+id).boundingBox()));
    assert.ok(Math.abs(a.y-b.y)<2 && a.x<b.x, 'Keep '+pair.join(' and ')+' together');
  }
  if (process.env.ACCOUNT_SCREENSHOTS) await desktop.screenshot({ path:process.env.ACCOUNT_SCREENSHOTS+'/signup-1366.png',fullPage:true });
  assert.equal(new URL(desktop.url()).searchParams.get('redirect'), league);
  await desktop.getByRole('button', { name: /Already have an account/ }).click();
  assert.equal(new URL(desktop.url()).searchParams.get('redirect'), league);
  await desktop.getByRole('link', { name: 'Back to shared page' }).click();
  await desktop.waitForURL(base + league);
  console.log('Desktop league preview and signup to sign-in handoff passed.');
  await desktop.route('**/rest/v1/rpc/find_group_by_invite_code', route => route.fulfill({ json: [{
    id: event, name: 'Weekend games', type: 'custom', member_count: 6, join_method: 'invite_only',
    is_expired: route.request().postDataJSON()?.p_code === 'OLD',
  }] }));
  await desktop.route('**/rest/v1/rpc/get_public_community', route => route.fulfill({ json: [] }));
  await desktop.goto(base + '/player/community/join/OLD');
  await desktop.getByRole('link', { name: 'Open another invite' }).click();
  await desktop.waitForURL(base + '/players#invite');
  for (const path of ['/player/community/join/TEAM', '/player/circles/join/' + event]) {
    await desktop.goto(base + '/players#invite');
    await desktop.locator('#player-invite').fill('Join us! ' + base + path);
    await desktop.getByRole('button', { name: 'Open invite' }).click();
    await desktop.waitForURL(base + path);
    await desktop.getByRole('link', { name: 'Create a free account', exact: true }).click();
    await desktop.locator('#firstName').waitFor();
    assert.equal(new URL(desktop.url()).searchParams.get('redirect'), path);
  }
  await desktop.close();
  console.log('Expired invitations, private community and Circle signup returns passed.');
}

try {
  await checkPlayerSignup();
  await checkPlayerInvites();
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
