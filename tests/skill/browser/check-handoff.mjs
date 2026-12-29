// Exercise the real guest, auth, share and saved-report UI with the fixture adapter.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const origin = 'http://127.0.0.1:5198';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const errors = [];
const button = (page, name) => page.getByRole('button', { name, exact: true });
const draft = page => page.evaluate(() => JSON.parse(localStorage.getItem('pulse.guest-skill.v4')));
const attempts = page => page.evaluate(() => JSON.parse(localStorage.getItem('pulse-assessment-v2-preview') ?? '{}').skill_assessment_attempts ?? []);
const route = page => page.evaluate(() => localStorage.getItem('skill-preview-route'));
const callback = async (page, type, id) => {
  const url = new URL(await page.evaluate(key => sessionStorage.getItem(key), 'preview-' + type + '-callback'));
  assert.equal(url.origin + url.pathname, origin + '/auth');
  const expected = [['redirect', '/skill-assessment?save=' + id]];
  if (type === 'email') expected.push(['confirm', '1']);
  assert.deepEqual([...url.searchParams], expected);
  return url.searchParams.get('redirect');
};

async function fixture(width) {
  const context = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
  await page.goto(origin + '/tests/skill/browser/index.html');
  return page;
}

async function guest(width) {
  const page = await fixture(width);
  await button(page, 'Seed guest questions').click();
  await button(page, 'See my results').click();
  await button(page, 'Create free account & save').waitFor();
  return page;
}

async function signup(page, immediate = false) {
  if (immediate) await page.evaluate(() => sessionStorage.setItem('preview-immediate-signup', 'yes'));
  await button(page, 'Create free account & save').click();
  await fillSignup(page);
  await button(page, 'Create free account').click();
}

async function fillSignup(page) {
  await page.locator('#firstName').fill('Test');
  await page.locator('#lastName').fill('Player');
  await page.locator('#state').click();
  await page.getByRole('option', { name: 'Massachusetts', exact: true }).click();
  for (const id of ['email', 'confirmEmail']) await page.locator('#' + id).fill('local@example.test');
  for (const id of ['password', 'confirmPassword']) await page.locator('#' + id).fill('local-fixture');
  await page.locator('#tosAccepted').check();
}

try {
  const direct = await fixture(375);
  await direct.getByRole('link', { name: 'Homepage', exact: true }).click();
  await direct.getByRole('link', { name: 'Create your free account' }).first().click();
  await direct.clock.install();
  await fillSignup(direct);
  await button(direct, 'Sign Up').click();
  await direct.getByText('Check your inbox', { exact: true }).waitFor();
  assert.equal(await direct.locator('#password').inputValue(), '');
  assert.equal(await direct.locator('#confirmPassword').count(), 0);
  assert.equal(await button(direct, 'Sign Up').count(), 0);
  assert.equal(await direct.getByRole('button', { name: /Resend in/ }).isDisabled(), true);
  await direct.clock.fastForward(62_000);
  await button(direct, 'Resend email').click();
  await direct.getByText(/If confirmation is still needed/).waitFor();
  assert.equal(await direct.evaluate(() => sessionStorage.getItem('preview-resends')), '1');
  assert.equal(await direct.locator('#password').getAttribute('placeholder'), 'Enter password');
  await direct.reload();
  await direct.getByText('Check your inbox', { exact: true }).waitFor();
  await direct.clock.fastForward(62_000);
  assert.equal(await button(direct, 'Resend email').isDisabled(), true);
  await direct.locator('#email').fill('local@example.test');
  await button(direct, 'Resend email').click();
  await direct.getByText(/If confirmation is still needed/).waitFor();
  assert.equal(await direct.evaluate(() => sessionStorage.getItem('preview-resends')), '2');
  await button(direct, 'Change email').click();
  await button(direct, 'Sign Up').waitFor();
  assert.equal(await direct.locator('#confirmEmail').inputValue(), '');
  assert.equal(await direct.locator('#password').inputValue(), '');
  await direct.context().close();
  console.log('Direct signup, confirmation, resend cooldown and email correction passed.');

  const page = await guest(320);
  const report = await draft(page);
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: text => sessionStorage.setItem('copied', text) } });
  });
  await button(page, 'Share card').click();
  const dialog = page.getByRole('dialog');
  assert.equal(await dialog.locator('input').inputValue(), '');
  await button(dialog, 'Copy link').click();
  assert.equal(await page.evaluate(() => sessionStorage.getItem('copied')), 'https://pulsepb.com/skill-assessment');
  await button(dialog, 'Copy caption').click();
  const caption = await page.evaluate(() => sessionStorage.getItem('copied'));
  assert.ok(caption.endsWith('https://pulsepb.com/skill-assessment') && !caption.includes(report.id));
  const [download] = await Promise.all([page.waitForEvent('download'), button(dialog, 'Download PNG').click()]);
  assert.equal(download.suggestedFilename(), 'pulse-self-assessment-square.png');
  await page.keyboard.press('Escape');
  await button(page, 'Copy link').click();
  assert.equal(await page.evaluate(() => sessionStorage.getItem('copied')), 'https://pulsepb.com/skill-assessment?source=friend');
  await button(page, 'Assessment introduction').click();
  await button(page, 'Start assessment').click();
  await button(page, 'Keep my results').click();
  assert.deepEqual(await draft(page), report);
  console.log('Guest export, private links and protection against accidental replacement passed.');

  // Storage may become full after the report was generated. Keep the browser
  // on the report until the player can safely leave for authentication.
  const canLeave = () => page.evaluate(() => window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'pulse.guest-skill.v4') throw new DOMException('Storage full', 'QuotaExceededError');
      write.call(this, key, value);
    };
    window.resumeWrites = () => { Storage.prototype.setItem = write; };
  });
  await button(page, 'Create free account & save').click();
  await button(page, 'Retry save').waitFor();
  assert.equal(await route(page), '/skill-assessment');
  assert.equal(await canLeave(), false);
  assert.deepEqual(await draft(page), report);
  await page.evaluate(() => window.resumeWrites());
  await button(page, 'Retry save').click();
  await button(page, 'Retry save').waitFor({ state: 'hidden' });
  assert.equal(await canLeave(), true);
  assert.deepEqual(await draft(page), report);
  console.log('A blocked save stayed on the report and recovered without triggering signup.');

  await signup(page);
  await page.getByText('Check your inbox', { exact: true }).waitFor();
  assert.equal(await page.locator('#password').inputValue(), '');
  assert.ok((await draft(page)).saveRequested);
  assert.equal((await attempts(page)).length, 0);
  const destination = await callback(page, 'email', report.id);
  await page.reload();
  await button(page, 'Sign in & save analysis').waitFor();
  await button(page, 'Continue with Google').click();
  await page.getByRole('dialog').getByText(/guardian permission/).waitFor();
  await button(page, 'Cancel').click();
  await button(page, 'Continue with Google').click();
  await button(page, 'Agree and continue').click();
  await callback(page, 'oauth', report.id);
  assert.deepEqual((await draft(page)).responses, report.responses);
  await button(page, 'Fail next save').click();
  await page.locator('#email').fill('local@example.test');
  await page.locator('#password').fill('local-fixture');
  await button(page, 'Sign in & save analysis').click();
  await button(page, 'Retry saving my analysis').waitFor();
  assert.equal(await route(page), destination);
  assert.deepEqual((await draft(page)).responses, report.responses);
  await button(page, 'Retry saving my analysis').click();
  await button(page, 'View my saved analysis').waitFor();
  assert.equal(await draft(page), null);
  await page.reload();
  await button(page, 'History').waitFor();
  assert.equal(await route(page), '/player/self-assessment?mode=view');
  assert.deepEqual((await attempts(page)).map(row => row.id), [report.id]);
  console.log('Email confirmation, refresh, cancelled OAuth, retry and saved history passed.');
  await page.context().close();

  const instant = await guest(1280);
  const { id } = await draft(instant);
  await signup(instant, true);
  await button(instant, 'View my saved analysis').click();
  await button(instant, 'History').waitFor();
  assert.deepEqual((await attempts(instant)).map(row => row.id), [id]);
  assert.equal(await draft(instant), null);
  console.log('Immediate signup session saved the original assessment once.');
  await button(instant, 'Simulate sign-out').click();
  await instant.evaluate(() => localStorage.setItem('skill-preview-route', '/skill-assessment?saved=1'));
  await instant.reload();
  const signIn = instant.getByRole('link', { name: 'Sign in to view results' });
  await signIn.waitFor();
  assert.equal(await button(instant, 'Start assessment').count(), 0);
  assert.equal(await instant.locator('.skill-gauge').count(), 0);
  await signIn.click();
  await instant.locator('#email').fill('local@example.test');
  await instant.locator('#password').fill('local-fixture');
  await button(instant, 'Sign In').click();
  await button(instant, 'History').waitFor();
  assert.equal(await route(instant), '/player/self-assessment?mode=view');
  assert.deepEqual((await attempts(instant)).map(row => row.id), [id]);
  console.log('A signed-out saved link returned to the original account history after login.');
  await instant.context().close();

  const original = await guest(390);
  const awaiting = await draft(original);
  await signup(original);
  await original.getByText('Check your inbox', { exact: true }).waitFor();
  const returned = await callback(original, 'email', awaiting.id);
  const second = await original.context().newPage();
  second.on('pageerror', error => errors.push(error.message));
  await second.route('**/*', r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
  await original.evaluate(path => {
    localStorage.setItem('skill-preview-route', path);
    localStorage.setItem('skill-preview-user', 'yes');
    localStorage.setItem('pulse_oauth_return', '/player/matches');
  }, returned);
  second.setDefaultTimeout(12_000);
  await second.goto(origin + '/tests/skill/browser/index.html');
  await button(second, 'View my saved analysis').waitFor();
  assert.equal(await draft(original), null);
  assert.equal(await second.evaluate(() => localStorage.getItem('pulse_oauth_return')), '/player/matches');
  assert.deepEqual((await attempts(original)).map(row => row.id), [awaiting.id]);
  await original.context().close();
  console.log('Confirmation in a second tab preserved the original ID and a newer redirect.');

  const secured = await guest(390);
  const pending = await draft(secured);
  await button(secured, 'Require mock email MFA').click();
  await button(secured, 'Sign in to save').click();
  await secured.locator('#email').fill('local@example.test');
  await secured.locator('#password').fill('local-fixture');
  await button(secured, 'Sign in & save analysis').click();
  await secured.locator('#email-code').waitFor();
  assert.equal((await attempts(secured)).length, 0);
  assert.equal((await draft(secured)).id, pending.id);
  await button(secured, 'Send code').click();
  await secured.locator('#email-code').fill('123456');
  await button(secured, 'Verify').click();
  await button(secured, 'View my saved analysis').waitFor();
  assert.deepEqual((await attempts(secured)).map(row => row.id), [pending.id]);
  await button(secured, 'Simulate sign-out').click();
  await secured.getByRole('heading', { name: /For the love/i }).waitFor();
  assert.equal(await secured.locator('.skill-gauge').count(), 0);
  await secured.context().close();
  console.log('Existing accounts complete MFA before saving.');

  const other = await guest(390);
  const local = await draft(other);
  await other.evaluate(path => {
    localStorage.setItem('skill-preview-route', path);
    localStorage.setItem('skill-preview-user', 'yes');
  }, destination);
  await other.reload();
  await other.getByText('Looking for your analysis?').waitFor();
  assert.equal((await attempts(other)).length, 0);
  assert.deepEqual(await draft(other), local);
  await other.getByRole('link', { name: 'Account flow' }).click();
  await other.getByRole('link', { name: 'Review guest results' }).click();
  await button(other, 'Save my analysis to my account').waitFor();
  assert.equal((await attempts(other)).length, 0);
  await other.evaluate(path => localStorage.setItem('skill-preview-route', path), destination);
  await other.evaluate(() => localStorage.removeItem('pulse.guest-skill.v4'));
  await other.reload();
  await other.getByRole('link', { name: 'Check my saved assessments' }).waitFor();
  assert.equal((await attempts(other)).length, 0);
  assert.deepEqual(errors, []);
  console.log('A mismatched or missing browser draft never triggers an automatic claim.');
} finally {
  await browser.close();
}
