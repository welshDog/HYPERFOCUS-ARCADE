import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createBridge } = require('../bridge/arcade-bridge.js');

function memStore(init) {
  const m = new Map(init ? Object.entries(init) : []);
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}
const mm = (reduce) => (q) => ({ matches: reduce && q.includes('reduce') });
const make = (storage = memStore(), reduce = false) => createBridge({ storage, matchMedia: mm(reduce), document: null });

test('earn adds to coins and pending', () => {
  const b = make();
  assert.equal(b.earn('vault', 12.9, 'box'), 12);
  assert.equal(b.getState().coins, 12);
  assert.equal(b.getState().pendingCoins, 12);
  assert.equal(b.getState().lastGame, 'vault');
});

test('earn rejects junk and caps a single call', () => {
  const b = make();
  b.earn('vault', -5); b.earn('vault', NaN); b.earn('nope', 5); b.earn('vault', Infinity);
  assert.equal(b.getState().coins, 0);
  b.earn('brain', 5000);
  assert.equal(b.getState().coins, 1000);
});

test('takePending resets pending but keeps coins', () => {
  const b = make();
  b.earn('brain', 7);
  assert.equal(b.takePending(), 7);
  assert.equal(b.takePending(), 0);
  assert.equal(b.getState().coins, 7);
});

test('unlockTrophy is once', () => {
  const b = make();
  assert.equal(b.unlockTrophy('vault:firstBox'), true);
  assert.equal(b.unlockTrophy('vault:firstBox'), false);
  assert.equal(typeof b.getState().trophies['vault:firstBox'], 'number');
});

test('corrupt storage resets without throwing', () => {
  const b = make(memStore({ 'hfz_arcade.v1': '{not json' }));
  assert.equal(b.getState().coins, 0);
  assert.equal(b.earn('vault', 2), 2);
});

test('storage that throws falls back to memory', () => {
  const bad = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() {} };
  const b = make(bad);
  assert.equal(b.earn('vault', 3), 3);
  assert.equal(b.earn('vault', 2), 5);
});

test('two tabs sharing storage do not clobber each other', () => {
  const s = memStore();
  const a = make(s), b = make(s);
  a.earn('vault', 5);
  b.earn('brain', 4);
  assert.equal(a.getState().coins, 9);
});

test('setSettings merges with defaults', () => {
  const b = make();
  b.setSettings({ sound: false });
  assert.deepEqual(b.getSettings(), { reducedMotion: 'auto', sound: false, highContrast: false });
});

test('setSettings ignores invalid values', () => {
  const b = make();
  b.setSettings({ reducedMotion: 'sideways', sound: 'yes' });
  assert.deepEqual(b.getSettings(), { reducedMotion: 'auto', sound: true, highContrast: false });
});

test('prefersReducedMotion follows setting then OS', () => {
  const off = make(memStore(), true);
  assert.equal(off.prefersReducedMotion(), true); // auto + OS reduce
  off.setSettings({ reducedMotion: 'off' });
  assert.equal(off.prefersReducedMotion(), false);
  const on = make(memStore(), false);
  assert.equal(on.prefersReducedMotion(), false);
  on.setSettings({ reducedMotion: 'on' });
  assert.equal(on.prefersReducedMotion(), true);
});

test('isArcade is true', () => {
  assert.equal(make().isArcade, true);
});

test('claimGift pays a known gift once, into coins and pending', () => {
  const store = memStore();
  const b = make(store);
  assert.equal(b.claimGift('welshdog'), 100);
  assert.equal(b.getState().coins, 100);
  assert.equal(b.getState().pendingCoins, 100);
  assert.equal(b.claimGift('welshdog'), 0);
  assert.equal(make(store).claimGift('welshdog'), 0, 'claim survives a reload');
  assert.equal(b.getState().coins, 100);
});

test('claimGift ignores unknown or junk codes', () => {
  const b = make();
  for (const c of ['nope', '', 'toString', '__proto__', null, 5]) assert.equal(b.claimGift(c), 0);
  assert.equal(b.getState().coins, 0);
  assert.equal(b.isGift('welshdog'), true);
  assert.equal(b.isGift('toString'), false);
});

test('clean() drops unknown gift keys', () => {
  const b = make(memStore({ 'hfz_arcade.v1': JSON.stringify({ coins: 3, gifts: { welshdog: 1, fake: 2 } }) }));
  assert.deepEqual(b.getState().gifts, { welshdog: 1 });
});
