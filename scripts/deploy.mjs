// Deploy dist/ to Vercel production. Project ids come from vercel-target.json via env vars,
// so no .vercel/ or .env.local link files are ever written into the published folder.
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { checkDist } from './lib/safety-gate.mjs';

if (!existsSync('dist/index.html')) { console.error('dist/ missing: run npm run build first'); process.exit(1); }
const bad = checkDist('dist');
if (bad.length) { console.error('❌ safety gate: refusing to deploy:\n  ' + bad.join('\n  ')); process.exit(1); }
const t = JSON.parse(readFileSync('vercel-target.json', 'utf8'));
const out = execSync('vercel deploy dist --prod --yes', {
  env: { ...process.env, VERCEL_ORG_ID: t.orgId, VERCEL_PROJECT_ID: t.projectId },
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'],
});
console.log(out.trim());
const leftovers = checkDist('dist');
if (leftovers.length) console.warn('⚠ dist/ gained files during deploy: ' + leftovers.join(', '));
