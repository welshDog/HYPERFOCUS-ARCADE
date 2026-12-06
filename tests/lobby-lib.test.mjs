import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rollUpFrames, flashScheduleOk, hasWebGL } from '../lobby/src/lib.ts';

test('rollUpFrames climbs to the target in at most 30 steps', () => {
  const f = rollUpFrames(0, 240, false);
  assert.equal(f.at(-1), 240);
  assert.ok(f.length <= 30 && f.length > 1);
  for (let i = 1; i < f.length; i++) assert.ok(f[i] > f[i - 1], 'strictly increasing');
  assert.ok(f.every(Number.isInteger));
});

test('rollUpFrames handles small gaps without repeats', () => {
  const f = rollUpFrames(10, 13, false);
  assert.deepEqual(f, [11, 12, 13]);
});

test('rollUpFrames jumps straight to the target with reduced motion or no gain', () => {
  assert.deepEqual(rollUpFrames(0, 240, true), [240]);
  assert.deepEqual(rollUpFrames(50, 50, false), [50]);
});

test('flashScheduleOk enforces at most 3 flashes in any 1s window', () => {
  assert.equal(flashScheduleOk([0, 300, 600]), true);
  assert.equal(flashScheduleOk([0, 200, 400, 600]), false);
  assert.equal(flashScheduleOk([0, 400, 800, 1000]), true, '0 and 1000 are a full second apart');
  assert.equal(flashScheduleOk([]), true);
});

test('hasWebGL is false when no context can be made', () => {
  const doc = { createElement: () => ({ getContext: () => null }) };
  assert.equal(hasWebGL(doc), false);
  const ok = { createElement: () => ({ getContext: (k) => (k === 'webgl2' ? {} : null) }) };
  assert.equal(hasWebGL(ok), true);
  const throws = { createElement: () => { throw new Error('nope'); } };
  assert.equal(hasWebGL(throws), false);
});

test('rollUpFrames is strictly increasing and ends on target for every gap 1..2000', () => {
  for (let gap = 1; gap <= 2000; gap++) {
    const f = rollUpFrames(7, 7 + gap, false);
    assert.equal(f.at(-1), 7 + gap, `gap ${gap} ends on target`);
    assert.ok(f.length <= 30, `gap ${gap} ≤ 30 frames`);
    for (let i = 1; i < f.length; i++) assert.ok(f[i] > f[i - 1], `gap ${gap} strictly increasing at ${i}: ${f}`);
  }
});
