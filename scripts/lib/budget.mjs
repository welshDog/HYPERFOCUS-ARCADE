import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

export const INITIAL_KB = 150;
export const ROOM_KB = 320;

const kb = (files, dir) => files.reduce((n, f) => n + gzipSync(readFileSync(join(dir, f))).length, 0) / 1024;

/**
 * Initial = JS that the lobby's index.html loads directly. Room = every other JS file in assets/
 * (the lazy 3D chunks). Returns sizes in gzipped KB and any violations ([] = within budget).
 */
export function checkBudget(distDir, entryHtml) {
  const html = readFileSync(join(distDir, entryHtml), 'utf8');
  const all = readdirSync(join(distDir, 'assets')).filter((f) => f.endsWith('.js'));
  const initial = all.filter((f) => html.includes(`/assets/${f}`));
  const room = all.filter((f) => !initial.includes(f));
  const initialKB = kb(initial, join(distDir, 'assets'));
  const roomKB = kb(room, join(distDir, 'assets'));
  const violations = [];
  if (initialKB > INITIAL_KB) violations.push(`initial JS ${initialKB.toFixed(1)} KB > ${INITIAL_KB} KB`);
  if (roomKB > ROOM_KB) violations.push(`room JS ${roomKB.toFixed(1)} KB > ${ROOM_KB} KB`);
  return { initialKB, roomKB, violations };
}
