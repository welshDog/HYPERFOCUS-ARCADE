import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  nextTier, startTier, TIER_SPEC, focusFromSwipe, isTap, shouldLoadRoom,
  readLobbyPref, writeLobbyPref, arcAngle, easeInOutCubic,
} from '../lobby/src/room/logic.ts';

test('nextTier steps down, gives up from low, and never climbs above the start tier', () => {
  assert.equal(nextTier('high', 'decline', 'high'), 'medium');
  assert.equal(nextTier('medium', 'decline', 'high'), 'low');
  assert.equal(nextTier('low', 'decline', 'medium'), 'giveup');
  assert.equal(nextTier('low', 'incline', 'medium'), 'medium');
  assert.equal(nextTier('medium', 'incline', 'medium'), 'medium');
  assert.equal(nextTier('medium', 'incline', 'high'), 'high');
});

test('startTier is high only for a fine pointer on a wide window', () => {
  assert.equal(startTier(true, 1440), 'high');
  assert.equal(startTier(false, 390), 'medium');
  assert.equal(startTier(true, 800), 'medium');
});

test('TIER_SPEC matches the spec', () => {
  assert.deepEqual(TIER_SPEC.high, { reflector: true, bloom: true, dust: 300, dpr: 2 });
  assert.deepEqual(TIER_SPEC.medium, { reflector: false, bloom: true, dust: 150, dpr: 1.5 });
  assert.deepEqual(TIER_SPEC.low, { reflector: false, bloom: false, dust: 0, dpr: 1 });
});

test('focusFromSwipe moves one cabinet on a long drag or a fast fling, clamped', () => {
  assert.equal(focusFromSwipe(-60, 0, 0, 3), 1);
  assert.equal(focusFromSwipe(60, 0, 0, 3), 0);
  assert.equal(focusFromSwipe(-10, -0.5, 1, 3), 2);
  assert.equal(focusFromSwipe(-10, -0.1, 1, 3), 1);
  assert.equal(focusFromSwipe(-200, 0, 2, 3), 2);
});

test('isTap only for small, quick touches', () => {
  assert.equal(isTap(3, 4, 120), true);
  assert.equal(isTap(30, 0, 100), false);
  assert.equal(isTap(2, 2, 500), false);
});

test('shouldLoadRoom needs every gate to pass', () => {
  const ok = { webgl: true, reduced: false, saveData: false, pref: 'auto', gaveUp: false };
  assert.equal(shouldLoadRoom(ok), true);
  for (const bad of [{ webgl: false }, { reduced: true }, { saveData: true }, { pref: 'off' }, { gaveUp: true }]) {
    assert.equal(shouldLoadRoom({ ...ok, ...bad }), false, JSON.stringify(bad));
  }
});

test('lobby pref never throws and treats junk as auto', () => {
  const throwing = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  assert.equal(readLobbyPref(throwing), 'auto');
  assert.doesNotThrow(() => writeLobbyPref(throwing, 'off'));
  assert.equal(readLobbyPref(null), 'auto');
  const m = new Map();
  const mem = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
  writeLobbyPref(mem, 'off');
  assert.equal(readLobbyPref(mem), 'off');
  assert.ok(m.has('hfz_lobby.v1'));
  m.set('hfz_lobby.v1', '{junk');
  assert.equal(readLobbyPref(mem), 'auto');
});

test('arcAngle and easing', () => {
  assert.ok(Math.abs(arcAngle(0) + (32 * Math.PI) / 180) < 1e-9);
  assert.equal(arcAngle(1), 0);
  assert.equal(easeInOutCubic(0), 0);
  assert.equal(easeInOutCubic(1), 1);
  assert.equal(easeInOutCubic(0.5), 0.5);
});
