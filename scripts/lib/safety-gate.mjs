import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const BAD_DIRS = new Set(['admin', 'supabase', '.claude', '.superpowers', '.git', 'tests', 'node_modules', '.vercel']);
const BAD_FILE = /^\.env(\..*)?$/;
const SERVICE_ROLE = /service_role/i;
const SECRET_KEYS = /\b(sk_live_|rk_live_|whsec_)[A-Za-z0-9]/;
const JWT = /eyJ[\w-]+\.(eyJ[\w-]+)\.[\w-]+/g;

/** Decode JWT payloads and report any carrying role=service_role (Supabase admin keys). */
function hasServiceRoleJwt(text) {
  for (const m of text.matchAll(JWT)) {
    try {
      const payload = JSON.parse(Buffer.from(m[1], 'base64url').toString('utf8'));
      if (String(payload.role).toLowerCase() === 'service_role') return true;
    } catch { /* not a JWT payload */ }
  }
  return false;
}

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
      } else {
        // Every file, any extension: latin1 keeps binary files readable without throwing.
        const text = readFileSync(full, 'latin1');
        if (SERVICE_ROLE.test(text)) found.push(`service_role in ${rel}`);
        if (hasServiceRoleJwt(text)) found.push(`service-role JWT in ${rel}`);
        if (SECRET_KEYS.test(text)) found.push(`secret key pattern in ${rel}`);
      }
    }
  };
  walk(dir);
  return found;
}
