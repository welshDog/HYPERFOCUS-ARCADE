// Proof for SUPERPOWER just-play mode: a full arcade run sends nothing, stores no run data,
// never shows a profile/fork/Lost Score/resume screen, and pays Arcade Coins.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { serveDist } from './lib/serve.mjs';

const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const live = process.env.SMOKE_BASE?.replace(/\/$/, '');
const server = live ? null : await serveDist('dist', 4600);
const ORIGIN = (live || 'http://localhost:4600') + '/';
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 360, height: 640, isMobile: true, hasTouch: true });
  const outside = [], errors = [];
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(ORIGIN) && !u.startsWith('data:') && !u.startsWith('blob:')) outside.push(u); });
  page.on('pageerror', (e) => errors.push(e.message));

  // Seed an old full-mode save: just-play must ignore it.
  await page.goto(ORIGIN + 'superpower/', { waitUntil: 'networkidle0' });
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('spa_run', JSON.stringify({ chamberIndex: 3, coins: 9, sceneQueue: ['x'], trackerJson: {} }));
    localStorage.setItem('spa_saved_run', localStorage.getItem('spa_run'));
  });
  await page.reload({ waitUntil: 'networkidle0' });
  const before = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
  const keysBefore = Object.keys(before);

  const forbidden = ['screen-resume', 'screen-fork', 'screen-lost-score', 'screen-reveal', 'screen-share', 'screen-thanks'];
  const seen = new Set();
  await page.click('#btn-enter');
  await page.waitForSelector('.btn-energy', { visible: true });
  await page.click('.btn-energy[data-energy="medium"]');

  const deadline = Date.now() + 5 * 60 * 1000;
  for (;;) {
    assert.ok(Date.now() < deadline, 'run did not finish within 5 minutes');
    const state = await page.evaluate(() => {
      const visible = [...document.querySelectorAll('.screen')].filter((s) => !s.classList.contains('hidden')).map((s) => s.id);
      return { visible };
    });
    state.visible.forEach((id) => seen.add(id));
    if (state.visible.includes('screen-arcade-done')) break;
    // Play like a button-masher: interstitials, any input, any button in the chamber.
    await page.evaluate(() => {
      const shown = (el) => el && el.offsetParent !== null && !el.disabled;
      const inter = document.getElementById('screen-interstitial');
      if (!inter.classList.contains('hidden')) { inter.click(); return; }
      const root = document.getElementById('game-content');
      const input = [...root.querySelectorAll('input')].find(shown);
      if (input) {
        input.value = String(Math.floor(Math.random() * 20));
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      }
      const leave = [...root.querySelectorAll('button')].find((b) => shown(b) && /Leave it for now/.test(b.textContent));
      if (leave) { leave.click(); return; }
      const clickable = [...root.querySelectorAll('button, [data-answer], .choice, .tile, .cell, .slot, [role="button"]')].filter(shown);
      if (clickable.length) clickable[Math.floor(Math.random() * clickable.length)].click();
    });
    await new Promise((r) => setTimeout(r, 120));
  }

  const result = await page.evaluate(() => ({
    keys: Object.keys(localStorage).sort(),
    values: Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])),
    coinsText: document.getElementById('arcade-done-coins').textContent,
    arcade: window.HFZArcade.getState(),
  }));
  assert.deepEqual(outside, [], 'no request may leave the arcade origin');
  assert.deepEqual(forbidden.filter((id) => seen.has(id)), [], 'profile/fork/Lost Score/resume screens must never show');
  const newKeys = result.keys.filter((k) => !keysBefore.includes(k));
  assert.deepEqual(newKeys.filter((k) => k !== 'hfz_arcade.v1' && !/mute|sound/i.test(k)), [], 'no run data written: ' + newKeys);
  // The seeded keys are exactly the ones SignalTracker/RunStateStore would write: they must be untouched.
  for (const k of keysBefore) assert.equal(result.values[k], before[k], `stored key ${k} was rewritten during a just-play run`);
  assert.match(result.coinsText, /\+\d+ Arcade Coins/);
  const runCoins = Number(result.coinsText.match(/\+(\d+)/)[1]);
  assert.equal(result.arcade.coins, runCoins, 'Arcade wallet got the run coins');
  assert.deepEqual(errors, []);
  console.log(`superpower just-play OK: screens ${[...seen].join(',')} | +${runCoins} coins | 0 outside requests | new keys: ${newKeys.join(',') || 'none'}`);
} finally {
  await browser.close();
  server?.close();
}
