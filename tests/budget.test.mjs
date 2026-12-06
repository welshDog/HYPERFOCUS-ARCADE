import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { checkBudget } from '../scripts/lib/budget.mjs';

const dist = (initialBytes, roomBytes) => {
  const d = mkdtempSync(join(tmpdir(), 'budget-'));
  mkdirSync(join(d, 'assets'));
  // random hex compresses ~2x, so size it to land near the wanted gzip size
  writeFileSync(join(d, 'assets', 'index-a.js'), randomBytes(initialBytes).toString('hex'));
  writeFileSync(join(d, 'assets', 'Room-b.js'), randomBytes(roomBytes).toString('hex'));
  writeFileSync(join(d, 'index.html'), '<script type="module" src="/assets/index-a.js"></script>');
  return d;
};

test('checkBudget passes small bundles', () => {
  assert.deepEqual(checkBudget(dist(10_000, 10_000), 'index.html').violations, []);
});

test('checkBudget flags an oversized initial bundle', () => {
  const r = checkBudget(dist(200_000, 1_000), 'index.html');
  assert.equal(r.violations.length, 1);
  assert.match(r.violations[0], /^initial JS \d+\.\d KB > 150 KB$/);
});

test('checkBudget flags an oversized room bundle', () => {
  const r = checkBudget(dist(1_000, 400_000), 'index.html');
  assert.match(r.violations.join(), /^room JS \d+\.\d KB > 320 KB$/);
});
