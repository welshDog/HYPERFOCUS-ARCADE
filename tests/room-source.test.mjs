// Wiring that only shows up on a real, struggling phone: pinned at the source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const room = readFileSync(new URL('../lobby/src/room/Room.tsx', import.meta.url), 'utf8');

test('the performance monitor falls back to 2D once it stops adjusting', () => {
  assert.match(room, /<PerformanceMonitor\s[^/]*?onFallback=/);
});

test('context-lost and pointercancel listeners are removed when the room unmounts', () => {
  assert.match(room, /removeEventListener\('webglcontextlost'/);
  assert.match(room, /removeEventListener\('pointercancel'/);
});
