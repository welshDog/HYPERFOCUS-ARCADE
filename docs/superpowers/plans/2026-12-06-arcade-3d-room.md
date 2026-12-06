# HYPERFOCUS ARCADE Phase 2: 3D Neon Room Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A lazy-loaded React Three Fiber arcade room layered over the 2D lobby. Players swipe between three procedural neon cabinets with live canvas previews, and the camera swoops into the chosen cabinet before the game opens. Quality steps down automatically, with a fallback to 2D.

**Architecture:** Everything lives in `lobby/src/room/`. Pure logic (gate, gesture, tiers, painters) sits in plain `.ts` files that `node --test` can test. `Room.tsx` is the R3F scene and the only entry for `React.lazy`. `App.tsx` decides whether to load it, owns the focus index, and renders the 2D overlay (title, tagline, PLAY, dots) driven by that index. The 2D lobby is untouched as the fallback.

**Tech Stack:** three ^0.182, @react-three/fiber ^9, @react-three/drei ^10, @react-three/postprocessing ^3, postprocessing ^6 (the same majors as Mind Vault), React 19, Vite 7. Tests run with `node --experimental-strip-types --test`, and smoke tests with puppeteer-core and SwiftShader.

**Spec:** `docs/superpowers/specs/2026-12-06-arcade-3d-room-design.md` (parent: `2026-12-06-hyperfocus-arcade-design.md`)

## Global Constraints
- Initial lobby JS is **under 150 KB gzipped**. The room's lazy chunk(s) total **under 320 KB gzipped**. `scripts/lib/budget.mjs` enforces both in `npm run build`.
- No request leaves the site origin. That means no drei `<Text>`, `<Environment>`, `useTexture`/`useGLTF` on URLs, or font loaders. All textures are `CanvasTexture`.
- Room gate: `webgl && !reduced && !saveData && pref !== 'off' && !sessionGaveUp`.
- Lobby-only pref key: `hfz_lobby.v1`, holding `{ room: 'auto' | 'off' }`, with try/catch on every access.
- Arc: radius 3, angles `[-32, 0, 32]` degrees, in `CABINETS` order. Swoop: 700 ms ease-in-out cubic, FOV 50→38, ending 0.35 units in front of the screen. Bloom only in the last 250 ms of the swoop. That's the only flash.
- Swipe: |dx| > 40 px or |vx| > 0.35 px/ms moves focus ±1, clamped. The canvas gets `touch-action: pan-y`.
- Tiers:
  - `high` = reflector floor + bloom + 300 dust + dpr ≤ 2
  - `medium` = plain floor + bloom + 150 dust + dpr ≤ 1.5
  - `low` = plain floor, no bloom, 0 dust, dpr 1
  - Start tier: `high` if `(pointer: fine)` and width > 900, else `medium`
- Screen canvas is 256×208. The focused cabinet repaints at 30 fps, the others at 15 fps.
- Branch `feat/3d-room`. One PR. **Never merge**: Lyndz merges. 8 GB RAM: one headless Chrome at a time.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Commit, push and PR are separate commands.

## Review Focus
1. **A WebGL context lost mid-session** (phones reclaim the GPU when backgrounded): the room must give up to 2D, not show a black canvas. → Task 3 handles `webglcontextlost` by calling `onGiveUp`; Task 4 smoke checks it with `WEBGL_lose_context`.
2. **A tap that's actually the end of a swipe** must not launch a game. → Task 1 `isTap(dx, dy, ms)` (|dx|, |dy| < 10 px and ms < 300), with a test.
3. **Pressing PLAY twice, or swiping during the swoop**: no double navigation, no focus change mid-swoop. → Task 3 locks input once launch starts; Task 4 smoke double-clicks PLAY and expects exactly one navigation.
4. **The browser Back button returning to a page left mid-swoop**: the camera must be back on the rail and input unlocked. → Task 3 `pageshow` reset; Task 4 smoke runs goBack after a launch.
5. **Slow chunk download, then the player taps 2D PLAY before the room appears**: the 2D lobby must work normally the whole time. → Task 4 smoke throttles the room chunk and plays from 2D.

---

### Task 1: Dependencies, pure room logic, bundle budget

**Files:**
- Modify: `lobby/package.json` (add the deps above)
- Create: `lobby/src/room/logic.ts` (holds the spec's `room/quality.ts` tier reducer too: one small pure module is easier to test), `scripts/lib/budget.mjs`
- Modify: `scripts/build.mjs` (call `checkBudget` after the lobby build)
- Test: `tests/room-logic.test.mjs`, `tests/budget.test.mjs`

**Interfaces (produces):**
- `type Tier = 'high' | 'medium' | 'low'`
- `startTier(fine: boolean, width: number): Tier`
- `nextTier(cur: Tier, ev: 'decline' | 'incline', start: Tier): Tier | 'giveup'`. Decline steps down a tier, and from `low` returns `'giveup'`. Incline steps up a tier, never above `start`.
- `TIER_SPEC: Record<Tier, { reflector: boolean; bloom: boolean; dust: number; dpr: number }>`
- `focusFromSwipe(dx: number, vx: number, cur: number, count: number): number`
- `isTap(dx: number, dy: number, ms: number): boolean`
- `shouldLoadRoom(o: { webgl: boolean; reduced: boolean; saveData: boolean; pref: 'auto' | 'off'; gaveUp: boolean }): boolean`
- `readLobbyPref(storage: Storage | null): 'auto' | 'off'` and `writeLobbyPref(storage: Storage | null, v: 'auto' | 'off'): void`. Both never throw, and junk reads as `'auto'`.
- `arcAngle(i: number): number` (radians, from `[-32, 0, 32]`) and `easeInOutCubic(t: number): number`
- `checkBudget(distDir: string, entryHtml: string): string[]`. It returns violations. "Initial" means the JS that `index.html` references directly. "Room" means every other JS file under `dist/assets`.

- [ ] **Step 1: Install deps** in `lobby/` with the exact majors. Confirm `npm run build` still passes.
- [ ] **Step 2: Write the failing tests:**
  - `nextTier`: `('high','decline','high')→'medium'`, `('medium','decline','high')→'low'`, `('low','decline','medium')→'giveup'`, `('low','incline','medium')→'medium'`, `('medium','incline','medium')→'medium'`
  - `startTier(true,1440)→'high'`, `(false,390)→'medium'`, `(true,800)→'medium'`
  - `focusFromSwipe(-60,0,0,3)→1`, `(60,0,0,3)→0`, `(-10,-0.5,1,3)→2`, `(-10,-0.1,1,3)→1`
  - `isTap(3,4,120)→true`, `(30,0,100)→false`, `(2,2,500)→false`
  - `shouldLoadRoom` is false when any single gate fails and true when all pass
  - Lobby pref: a throwing storage reads `'auto'` and writes without throwing; it round-trips `'off'`; `'{junk'` reads as `'auto'`
  - `checkBudget` on a temp dist with a 200 KB-gzip initial file reports `initial JS 200.0 KB > 150 KB`
- [ ] **Step 3: Run `npm test`.** Expected: FAIL (modules missing).
- [ ] **Step 4: Implement `logic.ts` and `budget.mjs`.** Wire `checkBudget` into `build.mjs` right after the lobby build: print a violation and exit 1.
- [ ] **Step 5: Run `npm test` and `npm run build`.** Expected: PASS, and the build prints `budget: initial X KB / room 0 KB`.
- [ ] **Step 6: Commit** `feat(room): pure room logic + bundle budget`.

### Task 2: Screen preview painters

**Files:**
- Create: `lobby/src/room/screens.ts`
- Test: `tests/room-screens.test.mjs`

**Interfaces (produces):**
- `type Painter = (ctx: CanvasRenderingContext2D, tMs: number, hue: number) => void`
- `PAINTERS: Record<'vault' | 'brain' | 'superpower', Painter>`. Each one clears and fills the 256×208 canvas, draws its preview (vault: a wireframe cube projected in 2D, rotating at 40°/s; brain: a 3×3 grid lit in the order `[4,0,8,2,6,1,7,3,5]`, one cell per 400 ms; superpower: a gold bolt plus 3 rings expanding over 3 s), then draws scanlines.
- `drawScanlines(ctx: CanvasRenderingContext2D, w: number, h: number): void`
- `litCell(tMs: number): number`: the brain grid index lit at time t

- [ ] **Step 1: Write the failing tests** with a recording fake context (an object whose methods push their names; `fillStyle`/`strokeStyle` setters record their values):
  - each painter at t = 0, 1000 and 5000 runs without throwing and calls `clearRect` or `fillRect` first
  - the vault painter's recorded `strokeStyle` values include `hsl(275`
  - `litCell(0) === 4`, `litCell(400) === 0`, `litCell(3600) === 4`
  - all painters call `drawScanlines`. Check it by asserting a run of ≥ 60 `fillRect` calls with height 1.
- [ ] **Step 2: Run `npm test`.** Expected: FAIL.
- [ ] **Step 3: Implement `screens.ts`.** It draws with the 2D canvas API only and has no DOM lookups.
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(room): canvas preview painters for cabinet screens`.

### Task 3: The room scene and lobby integration

**Files:**
- Create: `lobby/src/room/Room.tsx` (default export; the only lazy entry), `lobby/src/room/Cabinet3D.tsx`, `lobby/src/room/Stage.tsx` (floor, sign, lights, dust), `lobby/src/room/CameraRig.tsx`, `lobby/src/room/canvasTex.ts` (marquee title, sign and grid textures)
- Modify: `lobby/src/App.tsx`, `lobby/src/styles.css`

**Interfaces:**
- Consumes: everything from Tasks 1–2, plus `CABINETS`.
- `Room` props: `{ focus: number; onFocus(i: number): void; launching: boolean; onLaunch(): void; onReady(): void; onGiveUp(): void; highContrast: boolean }`
  - `onReady` fires after the first rendered frame.
  - `onGiveUp` fires on tier `'giveup'` or on `webglcontextlost`.
- In `App.tsx`:
  - `const RoomLazy = lazy(() => import('./room/Room'))`
  - state `focus`, `roomReady`, `roomGone`
  - a module-level `let sessionGaveUp = false`
  - the existing `launch(c)` is reused by the overlay PLAY button and by `onLaunch`. With the room present it waits 700 ms (the swoop) instead of 420 ms.

- [ ] **Step 1: `Room.tsx`.** A `<Canvas>` with `dpr` from `TIER_SPEC`, `gl={{ antialias: tier !== 'low', powerPreference: 'high-performance' }}`, `frameloop` set to `'never'` while `document.hidden`, and `onCreated` registering `webglcontextlost` → `onGiveUp`. It also holds `<PerformanceMonitor onDecline/onIncline>` feeding `nextTier`, and `<EffectComposer><Bloom luminanceThreshold={0.6} intensity={0.9} mipmapBlur/></EffectComposer>` only when `TIER_SPEC[tier].bloom`. Pointer handlers on the canvas wrapper use `focusFromSwipe` and `isTap`. Input is ignored while `launching`.
- [ ] **Step 2: `Cabinet3D.tsx`.** Procedural cabinet: body, slanted marquee with a `CanvasTexture` title, screen plane with a per-cabinet `CanvasTexture` repainted in `useFrame` at 30 or 15 fps (`needsUpdate = true`), deck with a joystick and buttons, and emissive trim at `hsl(hue 100% 62%)`. Click: focused → `onLaunch`, else `onFocus(i)`. `launching && focused` ramps the screen's emissive intensity over the last 250 ms.
- [ ] **Step 3: `Stage.tsx`.** `MeshReflectorMaterial` floor when `TIER_SPEC.reflector`, otherwise a plane with a canvas grid texture. Also the back-wall sign (canvas texture "HYPERFOCUS ARCADE" plus emissive tube boxes), one point light per cabinet in its hue, and `Points` dust (count from the tier; drifting up; off when `highContrast`).
- [ ] **Step 4: `CameraRig.tsx`.** It damps the rig rotation toward `-arcAngle(focus)`, adds idle sway ±0.6° over 8 s, and on `launching` runs the 700 ms dolly and FOV move with `easeInOutCubic`. On `pageshow` with `persisted` it resets to the rail.
- [ ] **Step 5: `App.tsx` integration.**
  - Compute the gate with `shouldLoadRoom` and render `<Suspense fallback={null}><RoomLazy …/></Suspense>` in a fixed layer behind the header.
  - When `roomReady`, add the `room-on` class: fade the canvas in over 600 ms, visually hide `.row` (it stays accessible), and show the overlay (focused title, tagline, PLAY ≥ 60 px in its hue) plus dots bound to `focus`.
  - Add ← / → keys.
  - Add the settings row "3D room: Auto/Off" using `readLobbyPref`/`writeLobbyPref`. Switching to Off unmounts the room at once.
  - `onGiveUp` sets `sessionGaveUp = true` and unmounts.
  - `pageshow` with `persisted` resets `launching`.
- [ ] **Step 6: Type-check and build.** Run `npm run build` (includes `tsc --noEmit` and the budget). Expected: PASS within budget.
- [ ] **Step 7: Eyeball it.** Take screenshots at 390×844 and 1440×900 into `shots/room-*.png`, view them, and tune materials and lights until it reads as a neon arcade (glow visible, nothing blown out, title readable).
- [ ] **Step 8: Commit** `feat(room): 3D neon arcade room with swipe, swoop and quality tiers`.

### Task 4: Smoke, share image, deploy

**Files:**
- Modify: `scripts/smoke.mjs`, `scripts/make-og.mjs` (wait for `.room-on`), `README.md`
- Test: `scripts/smoke.mjs`

- [ ] **Step 1: Write the new smoke checks** (desktop viewport 1440×900, SwiftShader):
  - `room mounts and hides the 2D row` (canvas present, `.room-on` set)
  - `drag left focuses brain` (overlay title `BRAIN ARCADE`)
  - `PLAY opens the focused game, once`: double-click PLAY, expect exactly one navigation, to `/brain/`
  - `back after launch resets the room` (goBack: `.room-on` present, PLAY enabled)
  - `context loss falls back to 2D`: call `WEBGL_lose_context.loseContext()`, then expect no canvas and `.row` visible
  - `slow room chunk: 2D PLAY works meanwhile`: intercept and delay `assets/Room*.js` by 5 s, click a 2D PLAY, expect navigation
  - `3D room Off keeps 2D`
  - `no WebGL keeps 2D` and `calm motion keeps 2D` (no canvas, `.row` visible, no room chunk requested)
  - `no requests leave the origin on /` (this applies to every check)
- [ ] **Step 2: Run `npm run build && npm run smoke`.** Expected: the new checks PASS and all Phase 1 checks stay green.
- [ ] **Step 3: Re-render `og.png`** from the room (`node scripts/make-og.mjs` after a build), view it, rebuild, and commit.
- [ ] **Step 4: Push and open the PR.** Push `feat/3d-room` and open the PR with the screenshots described. Then `npm run deploy`, run `SMOKE_BASE=https://hyperfocus-arcade.vercel.app npm run smoke`, and expect all green.
- [ ] **Step 5: Commit** `chore(room): smoke checks, share image, README` (if not already in Steps 3–4).
