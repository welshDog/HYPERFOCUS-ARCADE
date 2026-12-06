// HYPERFOCUS ARCADE smoke test at phone size. Serves dist/ (or tests SMOKE_BASE=<live url>).
// One browser at a time (8 GB machine). Screenshots land in shots/.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { serveDist } from './lib/serve.mjs';

const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const live = process.env.SMOKE_BASE?.replace(/\/$/, '');
const server = live ? null : await serveDist('dist', 4600);
const BASE = live || 'http://localhost:4600';
mkdirSync('shots', { recursive: true });

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
const results = [];
const check = async (name, fn) => {
  try { await fn(); results.push(`✅ ${name}`); } catch (e) { results.push(`❌ ${name}: ${e.message}`); }
};

async function open(path, { reduce = false, noWebGL = false, blockStorage = false } = {}) {
  const page = await browser.newPage();
  await page.setViewport({ width: 360, height: 640, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  if (reduce) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  if (noWebGL) {
    await page.evaluateOnNewDocument(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
        return /webgl/i.test(kind) ? null : orig.call(this, kind, ...rest);
      };
    });
  }
  if (blockStorage) {
    // Safari/Chrome with storage blocked: touching localStorage throws (as in some in-app browsers).
    await page.evaluateOnNewDocument(() => {
      Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } });
    });
  }
  const errors = [], failed = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(BASE)) failed.push(`${r.status()} ${r.url()}`); });
  page.on('requestfailed', (r) => { if (r.url().startsWith(BASE)) failed.push(`FAILED ${r.url()}`); });
  await page.goto(BASE + path, { waitUntil: 'networkidle0', timeout: 45000 });
  return { page, errors, failed };
}

try {
  for (const [path, shot] of [['/', 'lobby'], ['/vault/', 'vault'], ['/brain/', 'brain'], ['/superpower/', 'superpower']]) {
    await check(`${path} loads clean with the bridge`, async () => {
      const { page, errors, failed } = await open(path);
      await new Promise((r) => setTimeout(r, 1200));
      const info = await page.evaluate(() => ({ arcade: window.HFZArcade?.isArcade, back: !!document.getElementById('hfz-back') }));
      await page.screenshot({ path: `shots/smoke-${shot}.png` });
      assert.equal(info.arcade, true, 'bridge present');
      assert.equal(info.back, path !== '/', 'back button only inside games');
      assert.deepEqual(failed, [], 'no failed requests');
      assert.deepEqual(errors, [], 'no console errors');
      await page.close();
    });
  }

  await check('coins earned in a game roll into the lobby counter', async () => {
    const { page } = await open('/brain/');
    await page.evaluate(() => { localStorage.removeItem('hfz_arcade.v1'); window.HFZArcade.earn('brain', 10, 'smoke'); });
    await page.click('#hfz-back');
    await page.waitForFunction(() => document.querySelector('[data-testid=coins]')?.textContent === '10', { timeout: 5000 });
    const pending = await page.evaluate(() => window.HFZArcade.getState().pendingCoins);
    assert.equal(pending, 0, 'pending coins were taken');
    await page.close();
  });

  await check('reduced motion: no particle canvas, launch goes straight to the game', async () => {
    const { page } = await open('/', { reduce: true });
    assert.equal(await page.$('[data-testid=particles]'), null);
    await Promise.all([page.waitForNavigation({ timeout: 5000 }), page.click('[data-testid=play-superpower]')]);
    assert.match(page.url(), /\/superpower\/$/);
    await page.close();
  });

  await check('no WebGL: Mind Vault cabinet explains instead of launching a blank page', async () => {
    const { page } = await open('/', { noWebGL: true });
    assert.ok(await page.$('[data-testid=blocked-vault]'), 'blocked message shown');
    assert.equal(await page.$('[data-testid=play-vault]'), null, 'no PLAY button for vault');
    assert.ok(await page.$('[data-testid=play-brain]'), 'other cabinets still playable');
    await page.close();
  });

  await check('superpower still plays with storage blocked', async () => {
    const { page, errors } = await open('/superpower/', { blockStorage: true });
    await page.click('#btn-enter');
    await page.waitForSelector('#screen-energy:not(.hidden)', { timeout: 4000 });
    assert.deepEqual(errors, []);
    await page.close();
  });

  await check('lobby "calm motion: on" reaches superpower', async () => {
    const { page } = await open('/');
    await page.evaluate(() => window.HFZArcade.setSettings({ reducedMotion: 'on', sound: false }));
    await page.goto(BASE + '/superpower/', { waitUntil: 'networkidle0' });
    await page.click('#btn-enter');
    await page.click('.btn-energy[data-energy="medium"]');
    // Calm motion skips the chamber intro card: the chamber is on screen straight away.
    const st = await page.evaluate(() => ({ game: !document.getElementById('screen-game').classList.contains('hidden'), muted: window.SPA.sound.muted }));
    await page.evaluate(() => window.HFZArcade.setSettings({ reducedMotion: 'auto', sound: true }));
    assert.equal(st.game, true, 'interstitial skipped when calm motion is on');
    assert.equal(st.muted, true, 'lobby sound off mutes the game');
    await page.close();
  });

  await check('brain: back button never covers a control or the title (hub + in game)', async () => {
    const { page } = await open('/brain/');
    const overlaps = () => page.evaluate(() => {
      const r = document.getElementById('hfz-back').getBoundingClientRect();
      const hit = [...document.querySelectorAll('button, a, input, h1, .pattern-item, .choice-item, .game-card, .game-machine, [data-answer]')]
        .filter((el) => el.id !== 'hfz-back' && el.offsetParent !== null)
        .filter((el) => { const b = el.getBoundingClientRect(); return b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top; });
      return hit.map((el) => el.className || el.tagName);
    });
    assert.deepEqual(await overlaps(), [], 'hub');
    await page.click('.game-machine[data-category="focus_primers"]');
    await new Promise((r) => setTimeout(r, 300));
    await page.click('#games-list .game-card');
    await new Promise((r) => setTimeout(r, 300));
    await page.click('#start-game');
    await new Promise((r) => setTimeout(r, 600));
    assert.deepEqual(await overlaps(), [], 'in game');
    await page.close();
  });

  await check('brain follows lobby sound off + calm motion on', async () => {
    const { page } = await open('/');
    await page.evaluate(() => window.HFZArcade.setSettings({ reducedMotion: 'on', sound: false }));
    await page.goto(BASE + '/brain/', { waitUntil: 'networkidle0' });
    const st = await page.evaluate(() => ({ sound: window.adhdArcade.playerState.settings.soundEnabled, calm: document.documentElement.classList.contains('hfz-calm') }));
    await page.evaluate(() => window.HFZArcade.setSettings({ reducedMotion: 'auto', sound: true }));
    assert.deepEqual(st, { sound: false, calm: true });
    await page.close();
  });

  await check('settings persist into the bridge', async () => {
    const { page } = await open('/');
    await page.click('.cog');
    await page.click('.seg button:nth-child(2)'); // Calm motion: On
    const s = await page.evaluate(() => window.HFZArcade.getSettings());
    assert.equal(s.reducedMotion, 'on');
    await page.evaluate(() => window.HFZArcade.setSettings({ reducedMotion: 'auto' }));
    await page.close();
  });
} finally {
  await browser.close();
  server?.close();
}

console.log(`smoke @ ${BASE}\n` + results.join('\n'));
if (results.some((r) => r.startsWith('❌'))) process.exit(1);
