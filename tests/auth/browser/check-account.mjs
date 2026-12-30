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
  await page.routeWebSocket('**/*', socket=>socket.close());
  const calls = { uploads: [], writes: [], resends: [], email: [], oauth: [], exchanges: 0, updates: 0, logout: 0 };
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
    if (path.startsWith('/storage/v1/object/avatars/') && req.method()==='POST') {
      calls.uploads.push(path);
      assert.ok(path.startsWith('/storage/v1/object/avatars/'+user.id+'/'));
      return reply({Key:path.slice('/storage/v1/object/'.length)});
    }
    if (path === '/rest/v1/profiles' && options.profile) {
      if (req.method() === 'PATCH') {
        const patch = req.postDataJSON();
        calls.writes.push(patch);
        assert.equal(url.searchParams.get('id'), 'eq.'+user.id);
        if (options.failSave) {
          options.failSave = false;
          return reply({code:'42501',message:'Fixture write failed'},403);
        }
        if (patch.name_locked) assert.equal(url.searchParams.get('name_locked'),'eq.false');
        if (patch.initial_self_rating) {
          assert.equal(url.searchParams.get('initial_self_rating'),'is.null');
          assert.equal(url.searchParams.get('total_matches'),'eq.0');
          assert.equal(url.searchParams.get('tutorial_completed'),'eq.false');
          if (options.interveningMatch) {
            Object.assign(options.profile,{total_matches:1,current_rating:3.24});
            return reply([]);
          }
        }
        Object.assign(options.profile,patch);
      }
      return reply(req.headers().accept?.includes('object') ? options.profile : [options.profile]);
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

function newProfile(provider) {
  return {
    id: user.id, player_state: 'onboarding', tutorial_completed: false, initial_self_rating: null,
    full_name: 'Test Player', first_name: provider ? null : 'Test', last_name: provider ? null : 'Player',
    display_name: null, town: null, state: provider ? null : 'MA', name_locked: !provider, avatar_url: null,
    current_rating: 3, week_start_rating: 3, total_matches: 0, wins: 0, losses: 0,
    total_points_for: 0, total_points_against: 0, avg_opponent_rating: 0,
  };
}

async function firstVisit(width, dark) {
  const provider = width === 390;
  const options = { profile: newProfile(provider), failSave: width === 320 };
  const { page, calls } = await fixture(width, dark, options);
  const link = name => page.getByRole('link', { name, exact: true });
  const heading = name => page.getByRole('heading', { name, exact: true });
  if (provider) {
    await page.goto(base + '/auth?mode=signup');
    await button(page, 'Continue with Google').click();
    await button(page, 'Agree and continue').click();
  } else {
    await page.goto(base + '/auth/confirm#type=signup&token_hash=example');
    await button(page, 'Confirm email').click();
  }
  await link('Review my profile').waitFor();
  assert.equal(page.url(), base + '/player/dashboard');
  assert.equal(await page.getByRole('dialog').count(), 0);
  assert.equal(await link('Use an invite').getAttribute('href'), '/players#invite');
  await layout(page, 'welcome');
  await link('Review my profile').click();
  await heading('Your player profile').waitFor();
  const display = page.getByLabel('Display name', { exact:true });
  assert.equal(await display.inputValue(), 'Test Player');
  const state = page.getByRole('combobox', {name:/US state/});
  await layout(page, 'profile');
  if (provider) {
    assert.equal(await state.inputValue(), '');
    await page.getByLabel('First name', { exact: true }).fill('  First  ');
    await page.getByLabel('Last name', { exact: true }).fill(' Last ');
    await state.selectOption('RI');
    await button(page, 'Save and continue').click();
    assert.deepEqual(calls.writes, []);
    const confirmation = page.getByRole('checkbox', {name:/confirm my first/});
    await confirmation.check();
    await page.getByLabel('Last name', {exact: true}).fill(' Guest ');
    assert.equal(await confirmation.isChecked(), false);
    await confirmation.check();
  } else {
    assert.equal(await state.inputValue(), 'MA');
    assert.equal(await page.getByLabel('First name', { exact:true }).count(), 0);
  }
  await display.fill('  Rally  ');
  await page.getByLabel(/Town \(optional\)/).fill('  Court  ');
  const save = button(page, 'Save and continue');
  if (width===320) {
    await button(page,'Exit setup').click();
    await button(page,'Keep editing').press('Enter');
    assert.equal(await display.inputValue(),'  Rally  ');
  }
  if (width===1366) {
    const photo = page.locator('input[type=file]');
    const choose = async size => {
      const data = await page.evaluate(size=>{
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = size;
        return canvas.toDataURL().split(',')[1];
      },size);
      await photo.setInputFiles({ name:'local.png', mimeType:'image/png', buffer:Buffer.from(data,'base64') });
    };
    await choose(120);
    await page.getByText(/For a crisp result/).waitFor();
    await choose(360);
    await button(page,'Fill frame').click();
    await button(page,'Fit photo').waitFor();
    assert.equal(calls.uploads.length,0);
    options.failSave=true;
  }
  if (options.failSave) {
    await save.click();
    await page.getByText(/Could not confirm your save/).waitFor();
    assert.equal(await display.inputValue(), '  Rally  ');
    assert.equal(options.profile.display_name, null);
  }
  await save.click();
  await heading('Your PULSE rating').waitFor();
  const saved = {display_name:'Rally', town:'Court'};
  if (width===1366) {
    assert.equal(calls.uploads.length,1);
    saved.avatar_url=options.profile.avatar_url;
    assert.ok(saved.avatar_url.includes('/object/public/avatars/'+user.id+'/'));
  }
  if (provider) Object.assign(saved, {first_name:'First',last_name:'Guest',full_name:'First Guest',name_locked:true,state:'RI'});
  assert.deepEqual(calls.writes.at(-1), saved);
  await layout(page, 'rating');
  if (width===320) {
    await button(page,'Exit setup').click();
    await link('Continue setup').waitFor();
    await page.reload();
    await link('Continue setup').click();
    await heading('Your PULSE rating').waitFor();
    await button(page,'Back').click();
    assert.equal(await display.inputValue(),'Rally');
    const count = calls.writes.length;
    await save.click();
    await heading('Your PULSE rating').waitFor();
    assert.equal(calls.writes.length,count);
  }
  if (provider) {
    await page.getByRole('button',{name:/3\.5 I mix/}).click();
    await button(page,'Use 3.50 and continue').click();
    await heading('Ready to play?').waitFor();
    assert.deepEqual(calls.writes.at(-1), {initial_self_rating:3.5, current_rating:3.5, week_start_rating:3.5});
  } else if (width===1366) {
    options.interveningMatch = true;
    await page.getByRole('button',{name:/3\.5 I mix/}).click();
    await button(page,'Use 3.50 and continue').click();
    await page.getByText(/Your profile changed/).waitFor();
    await page.getByText('3.24', {exact:true}).waitFor();
    assert.equal(options.profile.initial_self_rating,null);
    await button(page,'Continue').click();
  } else {
    await button(page,'Keep 3.00 and continue').click();
    assert.equal(options.profile.initial_self_rating, null);
  }
  await heading('Ready to play?').waitFor();
  await layout(page, 'play');
  const finish = provider ? page.getByRole('button',{name:/Use an invite/}) : button(page,'Go to dashboard');
  if (width===320) {
    options.failSave = true;
    await finish.click();
    await page.getByText(/Could not confirm your save/).waitFor();
    assert.equal(options.profile.tutorial_completed,false);
  }
  const beforeFinish = calls.writes.length;
  await finish.evaluate(el=>{el.click(); el.click();});
  await page.waitForURL(base + (provider?'/players#invite':'/player/dashboard'));
  assert.deepEqual(calls.writes.slice(beforeFinish),[{tutorial_completed:true}]);
  if (provider) await page.locator('#player-invite').waitFor();
  else {
    await page.getByRole('region',{name:'Player overview'}).waitFor();
    // The desktop case added a photo and recorded a match in another tab.
    // All checklist items are complete, so the checklist should disappear.
    assert.equal(await page.getByText('Get started',{exact:true}).count(),width===1366 ? 0 : 1);
    assert.equal(await link('Continue setup').count(),0);
  }
  assert.equal(await page.evaluate(id=>localStorage.getItem('pulse:quick-start:'+id),user.id),null);
  await page.goto(base + '/player/profile');
  await page.getByText('PULSE quick start',{exact:true}).click();
  if (width===320) {
    await button(page,'Continue without changes').click();
    await button(page,'Exit setup').click();
    await page.waitForURL(base+'/player/profile');
    await page.getByText('PULSE quick start',{exact:true}).click();
  }
  await save.click();
  await heading('Your PULSE rating').waitFor();
  assert.equal(await page.getByRole('button',{name:/3\.5 I mix/}).count(),0);
  await button(page,'Continue').click();
  await page.getByRole('button',{name:/Find players/}).click();
  await page.waitForURL(base+'/player/friends');
  assert.equal(calls.writes.length, beforeFinish+1);
  await page.close();
  console.log('Account, quick start and safe replay passed', width);
}

async function skipSetup() {
  const options = { profile:newProfile(true),failSave:true };
  const {page,calls} = await fixture(375, false, options);
  await page.goto(base+'/auth');
  await page.locator('#email').fill(user.email);
  await page.locator('#password').fill('local-fixture');
  await button(page,'Sign In').click();
  await button(page,'Skip setup').click();
  await page.getByText(/Could not confirm your save/).waitFor();
  assert.equal(options.profile.tutorial_completed,false);
  await button(page,'Skip setup').click();
  await page.getByText('Confirm your league name').waitFor();
  await page.reload();
  await page.getByText('Confirm your league name').waitFor();
  assert.equal(await button(page,'Skip setup').count(),0);
  assert.deepEqual(calls.writes,[{tutorial_completed:true},{tutorial_completed:true}]);
  await page.close();
  console.log('Failed skip, retry and reloading Home passed');
}

try {
  for (const [width, dark] of [[320, false], [390, true], [1366, false]]) await firstVisit(width,dark);
  await skipSetup();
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
