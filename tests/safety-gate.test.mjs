import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { checkDist } from '../scripts/lib/safety-gate.mjs';

function tree(files) {
  const dir = mkdtempSync(join(tmpdir(), 'gate-'));
  for (const [p, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, p)), { recursive: true });
    writeFileSync(join(dir, p), body);
  }
  return dir;
}

test('clean tree passes', () => {
  assert.deepEqual(checkDist(tree({ 'index.html': '<html>', 'superpower/js/a.js': 'ok' })), []);
});

for (const bad of ['superpower/.env', 'superpower/.env.local', 'superpower/admin/x.html', 'superpower/supabase/schema.sql',
  '.claude/settings.json', 'superpower/.superpowers/a.md', 'brain/tests/a.js', 'vault/.git/HEAD']) {
  test(`flags ${bad}`, () => {
    const v = checkDist(tree({ 'index.html': 'x', [bad]: 'x' }));
    assert.ok(v.length > 0 && v.every((s) => bad.startsWith(s)), JSON.stringify(v));
  });
}

test('flags SERVICE_ROLE text inside a file', () => {
  const v = checkDist(tree({ 'superpower/js/config.js': 'const k = "SUPABASE_SERVICE_ROLE_SECRET"' }));
  assert.deepEqual(v, ['SERVICE_ROLE in superpower/js/config.js']);
});
