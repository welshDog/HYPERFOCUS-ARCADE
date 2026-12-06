# 🕹️ HYPERFOCUS ARCADE

All the Hyperfocus games behind one neon front door, with one ⚡ Arcade Coins wallet shared across every game.

**Live:** https://hyperfocus-arcade.vercel.app

| Path | Game | Source repo |
|---|---|---|
| `/` | Neon lobby + 3D arcade room | this repo (`lobby/`) |
| `/vault/` | 🧠 MIND VAULT | `../-MIND-VAULT-ULTIMATE-GAME` |
| `/brain/` | 🕹️ ADHD BRAIN ARCADE | `../-ULTIMATE-ADHD-BRAIN-ARCADE-` |
| `/superpower/` | ⚡ SUPERPOWER ARCADE (just-play mode: no profile, nothing sent) | `../SUPERPOWER-ARCADE` |

## How it works
- `games.json` pins each game to a commit. `npm run build` exports only the allowlisted files at that commit, builds Mind Vault under `/vault/`, injects `bridge/arcade-bridge.js` into every game, builds the lobby, then runs a **safety gate** that fails the build if any secret or private file reached `dist/`.
- **The 3D room** (`lobby/src/room/`) loads after the 2D lobby has painted and fades in over it: swipe, arrow keys or the dots move between cabinets, PLAY swoops the camera into the screen. It never loads with calm motion, no WebGL, data saver or *3D room: Off* (settings). Slow frames step quality down (mirror floor → glow → 2D); a lost GPU falls back to 2D. Budgets, checked on every build: first-screen JS ≤ 150 KB gzip, room ≤ 320 KB.
- `?room-stay` keeps the room up on slow frames (for headless checks on a software GPU).
- `window.HFZArcade` (the bridge) holds the shared wallet in `localStorage` key `hfz_arcade.v1`. Games call `HFZArcade?.earn(...)`. Without the bridge, every game runs exactly as it does on its own.

## Status (2026-12-06)
- ✅ **Phase 1**, the playable arcade: live and merged (#1, re-pin #2).
- ✅ **Phase 2**, the 3D neon room: live and merged (#3). Lyndz has tested it and it works well.
- ⏸️ **Phase 3**, trophies and sharing: not started, paused for now. Before building:
  - Decide what a trophy should make a player do next (screenshot and share, try another game, or come back tomorrow).
  - Fix the Brain Arcade loophole (Start→Finish pays 5 coins in two taps) before any "100 coins" trophy exists.
  - Only Mind Vault reports trophies today (`vault:<id>`). Brain Arcade and SUPERPOWER report none.
  - The lobby's 🏆 pill is a count only. There's no trophy wall yet.

## Commands
```
npm test        # unit tests
npm run build   # → dist/
npm run smoke   # headless checks against dist/ (or SMOKE_BASE=<url>); SMOKE_ONLY=<regex> runs a subset
npm run deploy  # build + safety gate + vercel deploy (project ids from vercel-target.json; no link files land in dist/)
node scripts/smoke-superpower.mjs   # proves just-play sends nothing (SMOKE_BASE works here too)
node scripts/make-og.mjs            # re-render lobby/public/og.png from the 3D room after a build, then build again
```

Design: `docs/superpowers/specs/2026-12-06-hyperfocus-arcade-design.md` · 3D room: `docs/superpowers/specs/2026-12-06-arcade-3d-room-design.md`
