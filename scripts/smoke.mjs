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

// Software WebGL so the 3D room can be checked on any machine.
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const results = [];
const ONLY = process.env.SMOKE_ONLY ? new RegExp(process.env.SMOKE_ONLY, 'i') : null;
const check = async (name, fn) => {
  if (ONLY && !ONLY.test(name)) return;
  const t0 = Date.now();
  try { await fn(); results.push(`✅ ${name}`); } catch (e) { results.push(`❌ ${name}: ${e.message}`); }
  console.log(`${results.at(-1)} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
};

async function open(path, { reduce = false, noWebGL = false, blockStorage = false } = {}) {
  const page = await browser.newPage();
  page.setDefaultNavigationTimeout(NAV_MS);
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
  await page.goto(BASE + path, { waitUntil: 'networkidle0' });
  return { page, errors, failed };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Upper limits, not delays: a check moves on as soon as the thing happens. Sized for a busy 8 GB laptop
// rendering the room on a software GPU, so load alone never fails a check.
const NAV_MS = 45000; // page loads and game launches
const ROOM_MS = 180000; // the 3D room coming up
const UI_MS = 15000; // something on screen changing
const DESK = { width: 1440, height: 900 };
// Room interactions run at phone size: medium tier, quick on a software GPU.
const PHONE = { width: 390, height: 844 };

/** The lobby on a desktop viewport, recording room-chunk loads and any request that leaves the site. */
async function openRoom({ viewport = PHONE, query = '?room-stay', reduce = false, noWebGL = false, delayRoomMs = 0, failRoom = false, wait = 'networkidle0' } = {}) {
  const page = await browser.newPage();
  page.setDefaultNavigationTimeout(NAV_MS);
  await page.setViewport(viewport);
  if (reduce) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  if (noWebGL) {
    await page.evaluateOnNewDocument(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/i.test(kind) ? null : orig.call(this, kind, ...rest); };
    });
  }
  const outside = [], roomLoads = [], navs = [], errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    const u = r.url();
    if (!u.startsWith(BASE) && !/^(data|blob):/.test(u)) outside.push(u);
    if (/\/assets\/Room-[^/]*\.js$/.test(u)) roomLoads.push(u);
    if (r.isNavigationRequest() && r.frame() === page.mainFrame()) navs.push(new URL(u).pathname);
  });
  if (failRoom) {
    await page.setRequestInterception(true);
    page.on('request', (r) => (/\/assets\/Room-[^/]*\.js$/.test(r.url()) ? r.abort('failed') : r.continue()));
  }
  if (delayRoomMs) {
    await page.setRequestInterception(true);
    page.on('request', (r) => {
      // The page may be gone (navigated or closed) by the time a long delay ends.
      if (/\/assets\/Room-[^/]*\.js$/.test(r.url())) setTimeout(() => r.continue().catch(() => {}), delayRoomMs);
      else r.continue();
    });
  }
  await page.goto(BASE + '/' + query, { waitUntil: wait, timeout: NAV_MS + 15000 });
  return { page, outside, roomLoads, navs, errors };
}
const roomReady = (page) => page.waitForSelector('.room-on', { timeout: ROOM_MS });
// The 2D row is a scroll-snap carousel: swipe the card into view (as a player would) and let the snap settle,
// or the tap lands mid-scroll and misses the button.
async function tapPlay(page, id) {
  const sel = `[data-testid=play-${id}]`;
  await page.$eval(sel, (a) => a.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }));
  await page.waitForFunction((s) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest(s);
  }, { timeout: 5000 }, sel);
  await sleep(300);
  // Tap → launch animation → game page: ~10 s on a busy laptop with software WebGL, so allow what open() allows.
  await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), page.click(sel)]);
}
const rowHidden = (page) => page.evaluate(() => getComputedStyle(document.querySelector('.row')).clipPath !== 'none');
const title = (page) => page.$eval('[data-testid=room-title]', (e) => e.textContent);
async function drag(page, dx) {
  await page.mouse.move(195, 380);
  await page.mouse.down();
  await page.mouse.move(195 + dx / 2, 382, { steps: 4 });
  await page.mouse.move(195 + dx, 384, { steps: 4 });
  await page.mouse.up();
  await sleep(300);
}

try {
  await check('room mounts over the lobby and hides the 2D row', async () => {
    const { page, outside, errors } = await openRoom({ viewport: DESK });
    await roomReady(page);
    assert.ok(await page.$('.room-canvas canvas'), 'canvas');
    assert.equal(await rowHidden(page), true, '2D row visually hidden');
    assert.equal(await title(page), 'BRAIN ARCADE', 'starts facing the middle cabinet');
    await sleep(2000);
    await page.screenshot({ path: 'shots/smoke-room.png' });
    assert.deepEqual(outside, [], 'no requests leave the site');
    assert.deepEqual(errors, []);
    await page.close();
  });

  await check('drags move one cabinet at a time; a tap does not launch', async () => {
    const { page, outside, navs } = await openRoom();
    await roomReady(page);
    await drag(page, -160);
    assert.equal(await title(page), 'SUPERPOWER', 'drag left → next cabinet');
    await drag(page, -160);
    assert.equal(await title(page), 'SUPERPOWER', 'clamped at the end');
    await drag(page, 160); await drag(page, 160);
    assert.equal(await title(page), 'MIND VAULT', 'drag right twice → first cabinet');
    await page.mouse.click(40, 190); // tap the dark wall above the cabinets
    await sleep(900);
    assert.deepEqual(navs.filter((p) => p !== '/'), [], 'no game opened');
    assert.deepEqual(outside, []);
    await page.close();
  });

  await check('arrow keys and dots move focus', async () => {
    const { page } = await openRoom();
    await roomReady(page);
    await page.keyboard.press('ArrowLeft');
    assert.equal(await title(page), 'MIND VAULT');
    await page.click('.dots button:nth-child(3)');
    assert.equal(await title(page), 'SUPERPOWER');
    assert.equal(await page.$eval('.dots button:nth-child(3)', (b) => b.getAttribute('aria-current')), 'true');
    await page.close();
  });

  await check('PLAY opens the focused game exactly once, even double-clicked', async () => {
    const { page, navs } = await openRoom();
    await roomReady(page);
    await Promise.all([
      page.waitForNavigation(),
      page.click('[data-testid=room-play]').then(() => page.click('[data-testid=room-play]').catch(() => {})),
    ]);
    assert.match(page.url(), /\/brain\/$/);
    assert.equal(navs.filter((p) => p === '/brain/').length, 1, `navigations: ${navs}`);
    await page.close();
  });

  await check('back from a game returns to a working room', async () => {
    const { page } = await openRoom();
    await roomReady(page);
    await Promise.all([page.waitForNavigation(), page.click('[data-testid=room-play]')]);
    // Back may restore the lobby from the back-forward cache (no new load), which is the case that matters.
    await page.evaluate(() => history.back());
    await page.waitForFunction(() => location.pathname === '/', { timeout: NAV_MS });
    await roomReady(page);
    await sleep(500);
    await page.keyboard.press('ArrowRight');
    assert.equal(await title(page), 'SUPERPOWER', 'input not stuck after the swoop');
    await Promise.all([page.waitForNavigation(), page.click('[data-testid=room-play]')]);
    assert.match(page.url(), /\/superpower\/$/);
    await page.close();
  });

  await check('losing the GPU falls back to the 2D lobby', async () => {
    const { page } = await openRoom();
    await roomReady(page);
    await page.evaluate(() => {
      const c = document.querySelector('.room-canvas canvas');
      (c.getContext('webgl2') || c.getContext('webgl')).getExtension('WEBGL_lose_context').loseContext();
    });
    await page.waitForFunction(() => !document.querySelector('.room-layer'), { timeout: UI_MS });
    assert.equal(await rowHidden(page), false, '2D row back');
    assert.ok(await page.$('[data-testid=play-brain]'), '2D PLAY buttons usable');
    await page.close();
  });

  await check('slow room download: the 2D lobby plays meanwhile', async () => {
    const { page } = await openRoom({ delayRoomMs: 120000, wait: 'domcontentloaded' });
    await page.waitForSelector('[data-testid=play-brain]', { timeout: 10000 });
    assert.equal(await page.$('.room-on'), null, 'room not up yet');
    // The room is held back for 2 minutes, longer than this check runs, so the tap is always on the 2D lobby.
    await tapPlay(page, 'brain');
    assert.match(page.url(), /\/brain\/$/);
    await page.close();
  });

  await check('"3D room: Off" keeps the 2D lobby, even after a reload', async () => {
    const { page, roomLoads } = await openRoom();
    await roomReady(page);
    await page.click('.cog');
    await page.click('[data-testid=room-off]');
    await page.waitForFunction(() => !document.querySelector('.room-layer'), { timeout: UI_MS });
    roomLoads.length = 0;
    await page.reload({ waitUntil: 'networkidle0' });
    await sleep(1500);
    assert.equal(await page.$('.room-layer'), null);
    assert.deepEqual(roomLoads, [], 'room chunk not even downloaded');
    await page.evaluate(() => localStorage.removeItem('hfz_lobby.v1'));
    await page.close();
  });

  await check('room chunk fails to download: the 2D lobby still works', async () => {
    const { page } = await openRoom({ failRoom: true });
    await sleep(2000);
    assert.ok(await page.$('[data-testid=play-brain]'), 'lobby still rendered');
    assert.equal(await rowHidden(page), false);
    await tapPlay(page, 'brain');
    assert.match(page.url(), /\/brain\/$/);
    await page.close();
  });

  await check('room Off then Auto brings the room back in the same visit', async () => {
    const { page } = await openRoom();
    await roomReady(page);
    await page.click('.cog');
    await page.click('[data-testid=room-off]');
    await page.waitForFunction(() => !document.querySelector('.room-layer'), { timeout: UI_MS });
    await sleep(500);
    await page.click('[data-testid=room-auto]');
    await roomReady(page);
    await page.evaluate(() => localStorage.removeItem('hfz_lobby.v1'));
    await page.close();
  });

  await check('room: hidden 2D links leave the tab order; swipes work over the text; pinch-zoom allowed', async () => {
    const { page } = await openRoom();
    await roomReady(page);
    assert.equal(await page.$eval('[data-testid=play-brain]', (a) => a.tabIndex), -1, 'invisible link not tabbable');
    assert.match(await page.$eval('.room-canvas', (e) => getComputedStyle(e).touchAction), /pinch-zoom/);
    const b = await page.$eval('.room-tagline', (e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await page.mouse.move(b.x, b.y);
    await page.mouse.down();
    await page.mouse.move(b.x - 80, b.y + 1, { steps: 4 });
    await page.mouse.move(b.x - 160, b.y + 2, { steps: 4 });
    await page.mouse.up();
    await sleep(300);
    assert.equal(await title(page), 'SUPERPOWER', 'swipe starting on the tagline moves focus');
    await page.close();
  });

  for (const [name, opts] of [['no WebGL', { noWebGL: true }], ['calm motion', { reduce: true }]]) {
    await check(`${name} keeps the 2D lobby and never downloads the room`, async () => {
      const { page, roomLoads } = await openRoom(opts);
      await sleep(1500);
      assert.equal(await page.$('.room-layer'), null);
      assert.equal(await rowHidden(page), false);
      assert.deepEqual(roomLoads, []);
      await page.close();
    });
  }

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
    await Promise.all([page.waitForNavigation(), page.click('[data-testid=play-superpower]')]);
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
