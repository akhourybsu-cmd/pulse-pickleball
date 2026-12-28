// Run against the local preview only. Account and response storage are fixtures.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const origin = 'http://127.0.0.1:5198';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.goto(origin + '/tests/skill/browser/index.html');
  const button = name => page.getByRole('button', { name, exact: true });
  const tab = name => page.getByRole('tab', { name, exact: true });
  const fit = async () => {
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), page.viewportSize().width);
    const clipped = await page.locator('.skill-studio button:visible, .skill-studio textarea:visible').evaluateAll(buttons =>
      buttons.filter(b => b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1).map(b => b.textContent));
    assert.deepEqual(clipped, []);
  };
  const resize = (width, height) => page.setViewportSize({ width, height });

  await button('Start assessment').click();
  await button('Show court example').waitFor();
  await button('7 of 10 chances').click();
  await resize(1280, 800);
  await button('Hide court example').waitFor();
  await fit();
  await button('Hide court example').click();
  await button('Save & continue').click();
  await button('Review').waitFor();
  await button('Show court example').waitFor();
  const centered = await page.locator('.skill-answer').boundingBox();
  assert.ok(Math.abs(centered.x + centered.width / 2 - 640) < 2);
  await button('Show court example').click();
  await resize(320, 640);
  await button('Show court example').waitFor();
  const review = button('Review');
  assert.equal(await review.evaluate(b => {
    const text = document.createRange();
    text.selectNodeContents(b.lastChild);
    return text.getClientRects().length;
  }), 1, 'Keep Review on one line on small phones');
  await button('Count on court').click();
  await button('Made it').click();
  await button('Review').click();
  await page.locator('[data-answer="v4_serve_0"]').click();
  await button('9 of 10 chances').click();
  await button('Save change').click();
  await page.locator('[data-answer="v4_serve_0"]').waitFor();
  assert.match(await page.locator('[data-answer="v4_serve_0"]').innerText(), /9\/10/);
  await button('Done').click();
  assert.match(await page.locator('.skill-counter').innerText(), /1 of 1/);
  await fit();

  await button('Seed guest questions').click();
  await button('See my results').click();
  await page.locator('.skill-court-check > summary').click();
  await button('Missed').click();
  await tab('Overview').focus();
  await page.keyboard.press('ArrowRight');
  await page.getByRole('tabpanel', { name: 'Skills' }).waitFor();
  await page.locator('.skill-group-toggle').first().click();
  for (const [width, height] of [[320, 640], [390, 844], [768, 1024], [1366, 768]]) {
    await resize(width, height);
    for (const dark of [true, false]) {
      await page.evaluate(value => document.documentElement.classList.toggle('dark', value), dark);
      for (const name of ['Skills', 'Scoring', 'Overview']) {
        await tab(name).click();
        await page.getByRole('tabpanel', { name }).waitFor();
        assert.equal(await page.getByRole('tabpanel').count(), 1);
        await fit();
      }
      const pickers = await page.getByRole('tabpanel', { name: 'Overview' }).getByRole('combobox').evaluateAll(controls =>
        controls.map(control => getComputedStyle(control).colorScheme));
      assert.deepEqual(pickers, [dark ? 'dark' : 'light', dark ? 'dark' : 'light']);
      assert.match(await page.locator('.skill-counter').innerText(), /0 of 1/);
      assert.equal(await page.locator('.skill-group-toggle').first().getAttribute('aria-expanded'), 'true');
    }
  }
  assert.deepEqual(errors, []);
  console.log('Assessment layout, keyboard navigation, review edits and practice state passed.');
} finally {
  await browser.close();
}
