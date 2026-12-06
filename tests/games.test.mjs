import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const games = JSON.parse(readFileSync(new URL('../games.json', import.meta.url), 'utf8'));
const sp = games.find((g) => g.id === 'superpower');

test('superpower arcade build forces just-play even without the bridge', () => {
  assert.match(sp.overrides['js/config.js'], /window\.SPA_ARCADE_BUILD = true;/);
});

test('superpower arcade build ships an api.js that cannot touch the network', () => {
  const api = sp.overrides['js/core/api.js'];
  assert.ok(api, 'api.js is overridden');
  assert.doesNotMatch(api, /fetch|XMLHttpRequest|sendBeacon|WebSocket/);
  assert.match(api, /window\.SPA_API = /);
});
