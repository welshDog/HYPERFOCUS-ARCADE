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
  assert.deepEqual(v, ['service_role in superpower/js/config.js']);
});

const b64url = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (payload) => `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url(payload)}.c2lnbmF0dXJlLWJ5dGVz`;

test('flags a Supabase service-role JWT by decoding it', () => {
  const v = checkDist(tree({ 'superpower/js/a.js': `const k = "${jwt({ iss: 'supabase', role: 'service_role' })}"` }));
  assert.deepEqual(v, ['service-role JWT in superpower/js/a.js']);
});

test('an anon-role JWT is allowed (public by design)', () => {
  assert.deepEqual(checkDist(tree({ 'superpower/js/a.js': `const k = "${jwt({ role: 'anon' })}"` })), []);
});

test('scans every file type and matches service_role in any case', () => {
  const v = checkDist(tree({ 'brain/notes.bak': 'SUPABASE_SERVICE_ROLE_KEY=x', 'brain/x.txt2': 'service_role here' }));
  assert.deepEqual(v.sort(), ['service_role in brain/notes.bak', 'service_role in brain/x.txt2']);
});

test('flags live payment secrets', () => {
  const v = checkDist(tree({ 'a.js': 'sk_live_51abcdef', 'b.js': 'whsec_abc123' }));
  assert.deepEqual(v.sort(), ['secret key pattern in a.js', 'secret key pattern in b.js']);
});
