import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAINTERS, litCell, SCREEN_W, SCREEN_H } from '../lobby/src/room/screens.ts';

/** A fake 2D context that records every call and every colour set. */
function fakeCtx() {
  const calls = [];
  const styles = [];
  const ctx = new Proxy({}, {
    get(_, k) {
      if (k === 'calls') return calls;
      if (k === 'styles') return styles;
      if (k === 'createLinearGradient' || k === 'createRadialGradient') {
        return () => ({ addColorStop() {} });
      }
      return (...a) => { calls.push([k, ...a]); };
    },
    set(_, k, v) { if (k === 'fillStyle' || k === 'strokeStyle' || k === 'shadowColor') styles.push(String(v)); calls.push(['set:' + String(k), v]); return true; },
  });
  return ctx;
}

const HUES = { vault: 275, brain: 190, superpower: 320 };

for (const [id, paint] of Object.entries(PAINTERS)) {
  test(`${id} painter draws without throwing at several times and clears first`, () => {
    for (const t of [0, 1000, 5000]) {
      const ctx = fakeCtx();
      paint(ctx, t, HUES[id]);
      const firstDraw = ctx.calls.find((c) => !String(c[0]).startsWith('set:'));
      assert.ok(['clearRect', 'fillRect'].includes(firstDraw[0]), `first draw was ${firstDraw[0]}`);
    }
  });

  test(`${id} painter finishes with scanlines`, () => {
    const ctx = fakeCtx();
    paint(ctx, 1000, HUES[id]);
    const lines = ctx.calls.filter((c) => c[0] === 'fillRect' && c[4] === 1 && c[3] === SCREEN_W);
    assert.ok(lines.length >= 60, `only ${lines.length} scanlines`);
  });
}

test('vault painter uses its hue', () => {
  const ctx = fakeCtx();
  PAINTERS.vault(ctx, 1000, 275);
  assert.ok(ctx.styles.some((s) => s.startsWith('hsl(275')), ctx.styles.join(' | '));
});

test('brain grid lights cells in the attract order, one per 400 ms', () => {
  assert.equal(litCell(0), 4);
  assert.equal(litCell(400), 0);
  assert.equal(litCell(3600), 4);
});

test('screen canvas is 256x208', () => {
  assert.equal(SCREEN_W, 256);
  assert.equal(SCREEN_H, 208);
});
