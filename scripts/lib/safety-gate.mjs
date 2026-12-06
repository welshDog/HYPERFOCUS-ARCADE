import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const BAD_DIRS = new Set(['admin', 'supabase', '.claude', '.superpowers', '.git', 'tests', 'node_modules', '.vercel']);
const BAD_FILE = /^\.env(\..*)?$/;
const TEXT = /\.(html?|js|mjs|cjs|css|json|map|txt|md|svg|ya?ml)$/i;

/** Walk dist/ and list anything that must never be published. [] means safe. */
export function checkDist(dir) {
  const found = [];
  const walk = (d) => {
    for (const name of readdirSync(d)) {
      const full = join(d, name);
      const rel = relative(dir, full).split(sep).join('/');
      if (statSync(full).isDirectory()) {
        if (BAD_DIRS.has(name)) { found.push(rel + '/'); continue; }
        walk(full);
      } else if (BAD_FILE.test(name)) {
        found.push(rel);
      } else if (TEXT.test(name) && readFileSync(full, 'utf8').includes('SERVICE_ROLE')) {
        found.push(`SERVICE_ROLE in ${rel}`);
      }
    }
  };
  walk(dir);
  return found;
}
