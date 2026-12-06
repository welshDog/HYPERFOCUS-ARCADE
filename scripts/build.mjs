// HYPERFOCUS ARCADE build: lobby + pinned games → dist/, then the safety gate.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureIcon, injectBridge } from './lib/inject.mjs';
import { checkDist } from './lib/safety-gate.mjs';
import { checkBudget } from './lib/budget.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = join(ROOT, '.build');
const DIST = join(ROOT, 'dist');
const games = JSON.parse(readFileSync(join(ROOT, 'games.json'), 'utf8'));
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: 'inherit' });
const log = (m) => console.log(`▶ ${m}`);

rmSync(BUILD, { recursive: true, force: true });
rmSync(DIST, { recursive: true, force: true });
mkdirSync(BUILD, { recursive: true });

// 1. Lobby first: its Vite build owns (and empties) dist/.
const lobby = join(ROOT, 'lobby');
if (existsSync(join(lobby, 'package.json'))) {
  log('lobby');
  if (!existsSync(join(lobby, 'node_modules'))) run('npm', ['ci'], lobby);
  run(process.execPath, [join(lobby, 'node_modules/typescript/bin/tsc'), '--noEmit'], lobby);
  run(process.execPath, [join(lobby, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', DIST, '--emptyOutDir'], lobby);
  const budget = checkBudget(DIST, 'index.html');
  console.log(`budget: initial ${budget.initialKB.toFixed(1)} KB / room ${budget.roomKB.toFixed(1)} KB (gzip)`);
  if (budget.violations.length) {
    for (const v of budget.violations) console.error(`❌ budget: ${v}`);
    process.exit(1);
  }
} else {
  log('lobby/ not present yet: skipping');
  mkdirSync(DIST, { recursive: true });
}

// 2. Games: export only allowlisted paths at the pinned commit.
for (const g of games) {
  const repo = resolve(ROOT, g.repo);
  const src = join(BUILD, g.id);
  const out = join(DIST, g.id);
  log(`${g.id} @ ${g.commit.slice(0, 7)}`);
  mkdirSync(src, { recursive: true });
  const tar = join(BUILD, `${g.id}.tar`);
  run('git', ['-C', repo, 'archive', '--format=tar', '-o', tar, g.commit, '--', ...g.paths]);
  run('tar', ['-xf', `../${g.id}.tar`], src); // relative: GNU tar reads 'H:' as a remote host

  if (g.kind === 'vite') {
    // Reuse the game repo's installed deps when its lockfile matches; else install fresh.
    const repoMods = join(repo, 'node_modules');
    const sameLock = existsSync(repoMods) &&
      readFileSync(join(repo, 'package-lock.json'), 'utf8') === readFileSync(join(src, 'package-lock.json'), 'utf8');
    if (sameLock) symlinkSync(repoMods, join(src, 'node_modules'), 'junction');
    else run('npm', ['ci'], src);
    try {
      run(process.execPath, [join(src, 'node_modules/vite/bin/vite.js'), 'build', `--base=/${g.id}/`, '--outDir', out, '--emptyOutDir'], src);
    } finally {
      // Never let a later clean of .build/ recurse into the game repo's real node_modules.
      if (sameLock) unlinkSync(join(src, 'node_modules'));
    }
  } else {
    cpSync(src, out, { recursive: true });
  }

  for (const [rel, body] of Object.entries(g.overrides || {})) writeFileSync(join(out, rel), body);
  const index = join(out, 'index.html');
  writeFileSync(index, ensureIcon(injectBridge(readFileSync(index, 'utf8'), g.corner)));
}

// 3. Shared files.
cpSync(join(ROOT, 'bridge/arcade-bridge.js'), join(DIST, 'arcade-bridge.js'));
cpSync(join(ROOT, 'vercel.json'), join(DIST, 'vercel.json'));

// 4. Safety gate.
const bad = checkDist(DIST);
if (bad.length) {
  console.error('❌ safety gate: refusing to publish:\n  ' + bad.join('\n  '));
  process.exit(1);
}
console.log('✅ safety gate: clean');
