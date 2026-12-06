import { test } from 'node:test';
import assert from 'node:assert/strict';
import { injectBridge } from '../scripts/lib/inject.mjs';

const TAG = '<script src="/arcade-bridge.js"></script>';
const page = '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<script src="app.js"></script>\n</head><body></body></html>';

test('bridge tag is the first thing in <head>, before any other script', () => {
  const out = injectBridge(page);
  const i = out.indexOf(TAG);
  assert.ok(i > out.indexOf('<head>'));
  assert.ok(i < out.indexOf('<meta charset'));
  assert.ok(i < out.indexOf('app.js'));
});

test('injection is idempotent', () => {
  const twice = injectBridge(injectBridge(page));
  assert.equal(twice.split(TAG).length - 1, 1);
});

test('corner is set on <html> and keeps existing attributes', () => {
  const out = injectBridge(page, 'br');
  assert.match(out, /<html lang="en" data-hfz-corner="br">/);
});

test('head with attributes still works', () => {
  const out = injectBridge('<html><head data-x="1"><title>t</title></head></html>');
  assert.ok(out.indexOf(TAG) < out.indexOf('<title>'));
});

test('page without <head> throws', () => {
  assert.throws(() => injectBridge('<html><body></body></html>'), /no <head>/);
});

import { ensureIcon } from '../scripts/lib/inject.mjs';

test('ensureIcon adds the arcade icon when a game has none', () => {
  const out = ensureIcon(page);
  assert.match(out, /<link rel="icon" href="\/favicon.svg" type="image\/svg\+xml">/);
  assert.equal(ensureIcon(out), out, 'idempotent');
});

test('ensureIcon keeps a game\'s own icon', () => {
  const own = page.replace('</head>', '<link rel="icon" href="favicon.svg"></head>');
  assert.equal(ensureIcon(own), own);
});
