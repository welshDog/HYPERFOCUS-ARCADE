# 🕹️ HYPERFOCUS ARCADE

All the Hyperfocus games behind one neon front door, with one ⚡ Arcade Coins wallet shared across every game.

| Path | Game | Source repo |
|---|---|---|
| `/` | Neon lobby | this repo (`lobby/`) |
| `/vault/` | 🧠 MIND VAULT | `../-MIND-VAULT-ULTIMATE-GAME` |
| `/brain/` | 🕹️ ADHD BRAIN ARCADE | `../-ULTIMATE-ADHD-BRAIN-ARCADE-` |
| `/superpower/` | ⚡ SUPERPOWER ARCADE (just-play mode: no profile, nothing sent) | `../SUPERPOWER-ARCADE` |

## How it works
- `games.json` pins each game to a commit. `npm run build` exports only the allowlisted files at that commit, builds Mind Vault under `/vault/`, injects `bridge/arcade-bridge.js` into every game, builds the lobby, then runs a **safety gate** that fails the build if any secret or private file reached `dist/`.
- `window.HFZArcade` (the bridge) holds the shared wallet in `localStorage` key `hfz_arcade.v1`. Games call `HFZArcade?.earn(...)`. Without the bridge, every game runs exactly as it does on its own.

## Commands
```
npm test        # unit tests
npm run build   # → dist/
npm run smoke   # headless phone-size checks against dist/ (or SMOKE_BASE=<url>)
vercel deploy dist --prod
```

Design: `docs/superpowers/specs/2026-12-06-hyperfocus-arcade-design.md`
