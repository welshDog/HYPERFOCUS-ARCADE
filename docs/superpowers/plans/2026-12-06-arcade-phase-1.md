# HYPERFOCUS ARCADE: Phase 1 (Playable Arcade) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One live Vercel link where all three games (Mind Vault, Brain Arcade, Superpower in just-play mode) can be played under `/vault`, `/brain` and `/superpower`. Every game feeds one ⚡ Arcade Coins wallet, shown in a fast 2D neon lobby at `/`.

**Architecture:** A new `HYPERFOCUS-ARCADE` repo holds the lobby (Vite + React + TS), a dependency-free `arcade-bridge.js`, and a build script. The script exports each sibling game repo at a pinned commit (`git archive`, allowlisted paths only), builds Mind Vault with `--base=/vault/`, injects the bridge into each game's `index.html`, then runs a safety gate over `dist/`. Each game gets a small, optional hook (`window.HFZArcade?.earn(...)`) in its own repo on a branch. Without the bridge, every game behaves exactly as it does today.

**Tech Stack:** Node 22 (`node --test`), Vite 7 + React 19 + TypeScript for the lobby, plain JS for the bridge, puppeteer-core with the system Chrome for smoke tests, Vercel CLI for deploys.

**Spec:** `docs/superpowers/specs/2026-12-06-hyperfocus-arcade-design.md`

## Global Constraints

- Game repos are siblings of this repo: `../-MIND-VAULT-ULTIMATE-GAME` (main @ `77670d6`), `../-ULTIMATE-ADHD-BRAIN-ARCADE-` (main @ `a713536`), `../SUPERPOWER-ARCADE` (main @ `8ef2845`). Quote the leading-dash paths in shells.
- Game changes go on a branch `feat/arcade-bridge` in each game repo, one PR each. **Never merge PRs.** Lyndz merges. `games.json` pins the PR-branch head commit until they're merged.
- The storage key is exactly `hfz_arcade.v1`. The global is exactly `window.HFZArcade`. Game ids are exactly `vault`, `brain`, `superpower`.
- **⚡ Arcade Coins** rates: Mind Vault crystals 1:1. Brain Arcade `5 + floor(score / 100)`, capped at 50 per game. Superpower: the run's final `wallet.coins`, 1:1.
- Effects: no more than 3 flashes per second, no full-screen strobe or flicker, reduced motion (`auto`/`on`/`off`) honoured, touch targets at least 56 px, audio only after a user tap, nothing that needs reading in order to play.
- Lobby JS is under 150 KB gzipped. Portrait first.
- `dist/` must never contain `.env*`, `admin/`, `supabase/`, `.claude`, `.superpowers`, `.git`, `tests/`, or the text `SERVICE_ROLE`.
- Superpower just-play mode: zero network requests to any origin other than the arcade's own, and no localStorage writes from SignalTracker or RunStateStore.
- RAM: 8 GB machine. Run one headless Chrome at a time. No Docker.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Run commit, push and PR creation as separate commands (a hook blocks chained git).

## Review Focus

1. **Storage blocked or broken** (TikTok in-app browser, Safari private mode, a corrupt `hfz_arcade.v1`): games and lobby must still run, with the wallet in memory only and never throwing. → Task 1 tests.
2. **Two tabs earning at once**: neither tab may wipe the other's coins, so re-read storage before every write. → Task 1 test.
3. **The back button covering game UI** on a 360×640 phone: it must not sit on top of a HUD control. → Task 7 smoke screenshot check.
4. **A Superpower run that was saved before arcade mode existed** (`spa_saved_run` in storage): just-play mode must ignore it, not resume into a fork or Lost Score. → Task 5 test.
5. **No WebGL / weak phone opening `/vault`**: the lobby must still work, and the Mind Vault cabinet shows a "needs a newer phone" state instead of a blank page. → Task 6 test.

---

### Task 1: Repo scaffold + arcade bridge

**Files:**
- Create: `package.json`, `.gitignore` (`node_modules`, `dist`, `.build`, `.vercel`, `.env*`), `.hyperfocus.yml` (name `HYPERFOCUS-ARCADE`, emoji 🕹️, tagline "All the Hyperfocus games, one neon arcade", category `games`, stack `Vite + React + static games`, tier `BUILDING`), `README.md` (what it is, `npm run build`, `npm run smoke`, deploy)
- Create: `bridge/arcade-bridge.js` (a classic script, not a module, so the plain-JS games can load it)
- Test: `tests/bridge.test.mjs`

**Interfaces:**
- Produces: `window.HFZArcade` with
  - `isArcade: true`
  - `earn(game: 'vault'|'brain'|'superpower', amount: number, reason: string): number`, which returns the new total. Ignores non-finite or ≤0 amounts and unknown games, floors amounts, and caps a single call at 1000. Adds to both `coins` and `pendingCoins`, and records `lastGame`.
  - `unlockTrophy(id: string): boolean`, true only the first time
  - `getState(): { v:1, playerName:string, coins:number, pendingCoins:number, trophies:Record<string,number>, settings:Settings, lastGame:string|null }`
  - `getSettings(): Settings` where `Settings = { reducedMotion:'auto'|'on'|'off', sound:boolean, highContrast:boolean }`. Default `{reducedMotion:'auto', sound:true, highContrast:false}`.
  - `setSettings(patch: Partial<Settings>): Settings`
  - `takePending(): number`, which returns `pendingCoins` and resets it to 0
  - `prefersReducedMotion(): boolean`, which resolves `auto` via `matchMedia('(prefers-reduced-motion: reduce)')`
  - `mountBackButton(opts?: { corner?: 'tl'|'tr'|'bl'|'br' }): void`, which renders a fixed 🕹️ link to `/` (aria-label "Back to arcade", 56×56 px, `z-index: 2147483000`). It runs on DOMContentLoaded unless `<html data-hfz-no-back>` is set. The corner is read from `<html data-hfz-corner="…">`, default `tl`.
- The bridge is built as a factory, `createBridge({ storage, matchMedia, document })`, exported via `module.exports` when present (for tests). When `window` exists it also does `window.HFZArcade = createBridge(...)`.

- [ ] **Step 1: Scaffold the repo.** Run `git init`, then add the files above. Set `package.json` scripts: `"test": "node --test tests/"`, `"build": "node scripts/build.mjs"`, `"smoke": "node scripts/smoke.mjs"`. Make the first commit with the existing spec and plan.
- [ ] **Step 2: Write the failing tests** in `tests/bridge.test.mjs` (with a `Map`-backed fake storage):
  - `earn adds to coins and pending`: `earn('vault', 12.9, 'box')` returns 12, so `getState().coins === 12` and `pendingCoins === 12`
  - `earn rejects junk`: `earn('vault', -5)`, `earn('vault', NaN)` and `earn('nope', 5)` all leave coins at 0. `earn('brain', 5000)` adds exactly 1000
  - `takePending resets`: after `earn('brain', 7)`, `takePending() === 7` and then `takePending() === 0`, while `coins` stays 7
  - `unlockTrophy is once`: the first call is true, the second is false, and `trophies['vault:firstBox']` is a number
  - `corrupt storage resets`: storage holds `'{not json'`, so `getState().coins === 0` and nothing throws
  - `storage that throws`: a storage whose `getItem`/`setItem` throw still lets `earn('vault', 3)` return 3 (in-memory fallback)
  - `two tabs don't clobber`: two bridges share one storage, `a.earn('vault',5)` then `b.earn('brain',4)`, so `a.getState().coins === 9`
  - `settings merge`: `setSettings({sound:false})` keeps `reducedMotion:'auto'`
  - `prefersReducedMotion`: with `'on'` it's true, with `'off'` it's false, and `'auto'` follows the fake `matchMedia`
- [ ] **Step 3: Run `npm test`.** Expected: FAIL (`createBridge` is not defined).
- [ ] **Step 4: Implement `bridge/arcade-bridge.js`.** Re-read and parse storage on every call, write after every change, and fall back to an in-memory object when storage throws. No dependencies, ES2019 syntax, under 4 KB unminified.
- [ ] **Step 5: Run `npm test`.** Expected: all bridge tests PASS.
- [ ] **Step 6: Commit** `feat: arcade bridge (shared coins, trophies, settings)`.

### Task 2: Build pipeline + safety gate

**Files:**
- Create: `games.json`: `[{ "id":"vault", "repo":"../-MIND-VAULT-ULTIMATE-GAME", "commit":"<sha>", "kind":"vite", "paths":["."] }, { "id":"brain", "repo":"../-ULTIMATE-ADHD-BRAIN-ARCADE-", "commit":"<sha>", "kind":"static", "paths":["index.html","app.js","style.css","agents","systems"] }, { "id":"superpower", "repo":"../SUPERPOWER-ARCADE", "commit":"<sha>", "kind":"static", "paths":["index.html","app.js","style.css","js","data","fonts","vendor"] }]`. Start with the main shas from Global Constraints; tasks 3–5 move the pins.
- Create: `scripts/lib/inject.mjs`, `scripts/lib/safety-gate.mjs`, `scripts/build.mjs`, `vercel.json`
- Test: `tests/inject.test.mjs`, `tests/safety-gate.test.mjs`

**Interfaces:**
- Produces: `injectBridge(html: string, corner?: string): string`, which inserts `<script src="/arcade-bridge.js"></script>` as the **first** child of `<head>` and adds `data-hfz-corner` to `<html>` when given. It is idempotent: a second call doesn't add a second tag.
- Produces: `checkDist(dir: string): string[]`, which returns a list of violations (relative paths or `"SERVICE_ROLE in <file>"`). An empty list means safe.
- Produces: the `dist/` layout `index.html` (lobby), `arcade-bridge.js`, `vault/`, `brain/`, `superpower/`, `vercel.json`.

- [ ] **Step 1: Write the failing tests:**
  - `injectBridge` puts the script before any other `<script>`. It is idempotent. It sets `data-hfz-corner="br"` when asked.
  - `checkDist` on a temp dir holding `superpower/.env` reports it. It reports `admin/x.html`, `supabase/schema.sql`, `.claude/settings.json`, `tests/a.js`, and a `.js` file containing `SERVICE_ROLE`. A clean temp dir returns `[]`.
- [ ] **Step 2: Run `npm test`.** Expected: FAIL.
- [ ] **Step 3: Implement both libs**, then `scripts/build.mjs`. Steps: clean `.build/` and `dist/`. For each game, `git -C <repo> archive <commit> -- <paths> | tar -x -C .build/<id>`. For `vite`, run `npm ci` then `npx vite build --base=/<id>/ --outDir <abs dist/id>`, skipping `tsc -b` since that type check runs in the game's own repo. For `static`, copy into `dist/<id>`. Then `injectBridge` each `dist/<id>/index.html` (corner: vault `bl`, brain `tl`, superpower `bl`; Task 7 adjusts after screenshots). Build the lobby (`npx vite build` in `lobby/`, out to `dist/`; skip if `lobby/` is missing until Task 6). Copy `bridge/arcade-bridge.js` and `vercel.json`. Run `checkDist`, and on any violation print it and `process.exit(1)`.
- [ ] **Step 4: Write `vercel.json`** with headers on `/(.*)`: `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: no-referrer`. Add `Cache-Control: public, max-age=31536000, immutable` on `/vault/assets/(.*)`. Set `"cleanUrls": false` and `"trailingSlash": true`, so `/vault` resolves to `/vault/`.
- [ ] **Step 5: Run `npm test`, then `npm run build`.** Expected: tests PASS, and the build ends with `safety gate: clean` and `dist/{vault,brain,superpower}/index.html` each starting their `<head>` with the bridge tag. Check with `ls dist/superpower` that it lists no `.env`, `admin` or `supabase`.
- [ ] **Step 6: Serve it with `npx serve dist -l 4600`.** Open `/vault/`, `/brain/` and `/superpower/` in headless Chrome and confirm all three boot with no 404s in the network log.
- [ ] **Step 7: Commit** `feat: build pipeline with allowlist export and safety gate`.

### Task 3: Mind Vault hook (in `-MIND-VAULT-ULTIMATE-GAME`, branch `feat/arcade-bridge`)

**Files:**
- Create: `src/arcade/bridge.ts`: a typed wrapper. `declare global { interface Window { HFZArcade?: {...} } }` plus `arcadeEarn(amount: number, reason: string): void`, `arcadeTrophy(id: string): void` and `arcadeReducedMotion(): 'auto'|'on'|'off'|null`. Each is a no-op or returns `null` when the bridge is absent.
- Modify: `src/state/store.ts`. In `completeBox`, after `set(...)`, call `arcadeEarn(crystalsEarned, \`box:${themeId}:${boxIndex}\`)`. In `unlockAchievement`, when it newly unlocks, call `arcadeTrophy(\`vault:${id}\`)`. In the default settings, `reducedMotion: arcadeReducedMotion() ?? 'auto'` (used only for a fresh save).
- Modify: `README.md`, adding a short "Arcade mode" section.

- [ ] **Step 1: Branch from `main`.** Implement the wrapper and the two store calls.
- [ ] **Step 2: Run `npm run build`** (this includes `tsc -b`). Expected: PASS with no type errors.
- [ ] **Step 3: Without the bridge**, run `npx vite preview`, solve the first tutorial box in headless Chrome, and confirm there are no console errors and `crystals` went up as before.
- [ ] **Step 4: Commit, push, and open a PR** titled "Arcade mode: report crystals + achievements to HYPERFOCUS ARCADE". Put the branch head sha in the arcade's `games.json` for `vault`.

### Task 4: Brain Arcade hook (in `-ULTIMATE-ADHD-BRAIN-ARCADE-`, branch `feat/arcade-bridge`)

**Files:**
- Create: `systems/arcadeCoins.js`: `coinsForScore(score: number): number` = `min(50, 5 + floor(max(0, score) / 100))`, with a `NaN` score giving 5. Exported via `module.exports` and `window.ArcadeCoins`.
- Modify: `app.js`. In `finishGame()`, after `calculateResults()`, call `window.HFZArcade?.earn('brain', ArcadeCoins.coinsForScore(this.currentSession.score), this.currentSession.game)`. In `renderGamesList`, when `window.HFZArcade` is present, skip games whose `init*` is a placeholder stub: Dual N-Back, Flanker Task, Stroop Challenge, Rhythm Sync, Memory Palace, Word Chain, Visual Tracking, Movement Micro, Creativity Spark and Emotion Detective. Keep this list as one array, `ARCADE_HIDDEN_GAMES`.
- Modify: `index.html` (add `<script src="systems/arcadeCoins.js">` before `app.js`), `.github/workflows/deploy.yml` (add `node tests/test_arcade_coins.js` to Run Tests), `.hyperfocus.yml` (tier `LIVE`; notes "unfrozen 2026-12-06 for HYPERFOCUS ARCADE")
- Test: `tests/test_arcade_coins.js`, in the style of the existing `test_difficulty_dial.js` (plain `assert`)

- [ ] **Step 1: Write the failing test.** `coinsForScore(0)===5`, `(250)===7`, `(99999)===50`, `(-10)===5` and `(NaN)===5`.
- [ ] **Step 2: Run `node tests/test_arcade_coins.js`.** Expected: FAIL (module not found).
- [ ] **Step 3: Implement it** and wire up `app.js` and `index.html`.
- [ ] **Step 4: Run the test, then all three test files.** Expected: PASS. Open `index.html` without the bridge and confirm all games are still listed.
- [ ] **Step 5: Commit, push and open a PR.** Pin the sha in `games.json` and widen the `brain` paths if `systems/arcadeCoins.js` needs it (it's already under `systems`).

### Task 5: Superpower just-play mode (in `SUPERPOWER-ARCADE`, branch `feat/arcade-just-play`)

**Files:**
- Create: `js/core/arcadeMode.js`: `isJustPlay(win): boolean` (true when `win.HFZArcade?.isArcade === true`) and `memoryStorage(): Storage-like` (`getItem/setItem/removeItem` over a `Map`). Exported via `module.exports` and `window.ArcadeMode`.
- Modify: `index.html`. Load `js/core/arcadeMode.js` before `app.js`, and add a `screen-arcade-done` section (big 🔓, "Vault cleared!", a `#arcade-done-coins` counter, a "🕹️ Back to the arcade" button linking to `/`, and "Play again").
- Modify: `app.js`. Add `const JUST_PLAY = ArcadeMode.isJustPlay(window)`. When it's true:
  - `newRunState` gives `SignalTracker` and `RunStateStore` `ArcadeMode.memoryStorage()`, and `quest: null`
  - `afterChamber` skips `forkFlow.queueForChamber`, `showLostScore` and `persistRun`, and goes straight to the next chamber or the end
  - `nextForkOrChamber` never shows forks
  - the end of the run calls `HFZArcade.earn('superpower', SPA.state.wallet.coins, 'run')`, then shows `screen-arcade-done` instead of `reveal()`
  - the quest-code button gets the `hidden` class
  - the saved-run resume screen is never shown, and the landing boot runs instead
  - `window.SPA_API` is never called
- Test: `tests/arcade_mode.test.js` (`node --test` style, matching the others). Extend `tests/e2e.test.js` if it statically checks the script list.

- [ ] **Step 1: Write the failing tests.** `isJustPlay({})===false` and `isJustPlay({HFZArcade:{isArcade:true}})===true`. For `memoryStorage`, a set then get round-trips and nothing touches `globalThis.localStorage`. Add a static test: `app.js` contains no `SPA_API` call outside the `!JUST_PLAY` paths. Assert that the functions `sendRun` and `tryQuestCode` each begin with `if (JUST_PLAY) return;`.
- [ ] **Step 2: Run `npm test`.** Expected: the new tests FAIL and the existing ones PASS.
- [ ] **Step 3: Implement it.** Confirm main already has the `feat/v3-polish-pack` fix: `index.html` loads `vendor/three.min.js` and has no CDN `<script src="https://…">`. If any CDN tag remains, cherry-pick `f2bdb47`.
- [ ] **Step 4: Run `npm test`.** Expected: the whole suite PASSES (including the existing `e2e.test.js` fetch scan).
- [ ] **Step 5: Network proof.** Serve the arcade `dist/` (after re-running the arcade build with this branch's sha pinned). Seed `localStorage.spa_saved_run` with an old saved run, then in headless Chrome play `/superpower/` through every chamber, answering randomly. Assert:
  - every request URL starts with `http://localhost:4600/`
  - `localStorage` gained no `spa_run`, `spa_saved_run` or signal-tracker keys
  - the resume screen never appeared
  - `#arcade-done-coins` is shown
  - `hfz_arcade.v1` coins went up by the run's coins

  Save this as `scripts/smoke-superpower.mjs` in the arcade repo.
- [ ] **Step 6: Commit, push and open a PR**, and pin the sha.

### Task 6: 2D neon lobby (`lobby/`)

**Files:**
- Create: `lobby/` Vite + React + TS app (`index.html`, `src/main.tsx`, `src/App.tsx`, `src/cabinets.ts`, `src/useArcade.ts`, `src/fx/` (`Scanlines.tsx`, `Particles.tsx`, `sound.ts`), `src/Settings.tsx`, `src/styles.css`)
- Create: `lobby/public/og.png` placeholder. Phase 3 replaces it.
- Test: `tests/lobby-lib.test.mjs` for the pure helpers in `lobby/src/lib.ts`, compiled via Vite's `esbuild` or written as `.mjs`.

**Interfaces:**
- Consumes: `window.HFZArcade` (Task 1). The lobby page loads `/arcade-bridge.js` with a `<script>` in `lobby/index.html` and sets `data-hfz-no-back`.
- `cabinets.ts` exports `CABINETS: { id:'vault'|'brain'|'superpower', title:string, emoji:string, tagline:string, href:string, hue:number, needsWebGL:boolean }[]`:
  - vault: 🧠, hue 275, `needsWebGL: true`
  - brain: 🕹️, hue 190
  - superpower: ⚡, hue 320
- `lib.ts` exports:
  - `rollUpFrames(from:number, to:number, reduced:boolean): number[]`, which returns `[to]` when reduced, otherwise at most 30 increasing integers ending at `to`
  - `flashScheduleOk(timestampsMs:number[]): boolean`, true when no 1-second window holds more than 3 flashes
  - `hasWebGL(doc: Document): boolean`

- [ ] **Step 1: Write the failing tests:**
  - `rollUpFrames(0,240,false)` ends at 240, is increasing, and has length ≤ 30
  - `rollUpFrames(0,240,true)` deep-equals `[240]`
  - `flashScheduleOk([0,300,600])` is true, and `([0,200,400,600])` is false
- [ ] **Step 2: Run `npm test`.** Expected: FAIL.
- [ ] **Step 3: Implement the lobby.**
  - Portrait layout: header with ⚡ coin counter and 🏆 trophy count, three tall cabinet cards with neon borders (`hue`), each with a looping CSS "screen glow", an emoji "attract" bob and a big 56 px+ PLAY button, plus a ⚙️ settings sheet (reduced motion auto/on/off, sound on/off, high contrast) that writes `HFZArcade.setSettings`.
  - On load, `takePending()` animates the counter with `rollUpFrames`, plays a coin chime (if sound is on and a tap has happened), and bursts particles from the counter.
  - Tapping PLAY runs a 350 ms "power-on" (a single brightness bloom on that card only, not full-screen), then `location.href = href`.
  - Scanlines are a static CSS gradient, with no flicker animation.
  - Particles are a canvas, and are off when reduced motion is on.
  - Sound is a WebAudio synth (blip, chime, power-on), created on the first pointerdown.
  - When `needsWebGL && !hasWebGL(document)`, the card shows "📱 needs a newer phone" and PLAY is disabled.
  - Add a one-line intro: "3 games. 1 wallet. Tap a cabinet."
  - Add an OG/Twitter meta title, description and `og:image` (`/og.png`).
- [ ] **Step 4: Run `npm test` and `npm run build`.** Expected: PASS. Check that the lobby JS gzipped is under 150 KB: `gzip -c dist/assets/*.js | wc -c`.
- [ ] **Step 5: Commit** `feat: 2D neon lobby`.

### Task 7: End-to-end smoke, deploy, manifests

**Files:**
- Create: `scripts/smoke.mjs` (puppeteer-core with the system Chrome at a 360×640 viewport, one browser at a time)
- Modify: `games.json` corners if the screenshots show overlap. Update `README.md` with the live URL.

- [ ] **Step 1: Write `scripts/smoke.mjs`.** It serves `dist/`, then for `/`, `/vault/`, `/brain/` and `/superpower/` it asserts no console errors, no failed requests, `window.HFZArcade.isArcade === true`, and that the back button exists on the three games and not on the lobby. It saves screenshots to `.build/shots/`. It also calls `HFZArcade.earn('brain', 10, 'smoke')` on `/brain/`, goes to `/`, and asserts the counter text ends at `10`. Finally it emulates `prefers-reduced-motion: reduce` and asserts the particle canvas is absent.
- [ ] **Step 2: Run `npm run build && npm run smoke`, then `node scripts/smoke-superpower.mjs`.** Expected: all PASS. Look at the screenshots, and if the 🕹️ button covers a HUD control, change that game's corner and re-run.
- [ ] **Step 3: Deploy.** Run `vercel deploy dist --prod` with the project name `hyperfocus-arcade` under the `bro-skis` scope (if the name is taken, use the closest one Vercel offers and record it). Fetch the live `/`, `/vault/`, `/brain/` and `/superpower/` and expect 200. Re-run smoke against the live URL with `SMOKE_BASE=<url>`. Fetch `/superpower/.env` and `/superpower/admin/` and expect 404.
- [ ] **Step 4: Find out why `mind-vault-hazel.vercel.app` returns 404** using `vercel ls mind-vault` / `vercel inspect`. Report the cause to Lyndz. Don't change that project without asking.
- [ ] **Step 5: Push the arcade repo** to a new GitHub repo `welshDog/HYPERFOCUS-ARCADE` (public, matching the game repos). Ask Lyndz before creating it. Commit `chore: live on Vercel` with the URL in the README and `.hyperfocus.yml` `url:`.

---

**Deliberate deviation from the spec:** §5.1 says the build runs "locally and in CI". Phase 1 builds locally and deploys with the Vercel CLI, because a CI build would need access to three sibling repos (some of them may be private). CI comes in a later phase.
