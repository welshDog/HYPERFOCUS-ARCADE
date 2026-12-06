# HYPERFOCUS ARCADE — Design

Date: 2026-12-06 · Status: APPROVED by Lyndz 2026-12-06 · Address: free Vercel link (`hyperfocus-arcade.vercel.app` or nearest available) for now; custom domain later

## 1. Intent

Put all three Hyperfocus games behind one front door: a single link Lyndz can drop in a TikTok bio or send to friends. The arcade should feel "next level", with a glowing neon arcade lobby and one coin wallet and trophy wall that carry across every game.

**Who it's for:** friends, plus people arriving from TikTok, mostly on phones and often inside TikTok's own in-app browser.

**Success:** someone taps the link on their phone, sees something gorgeous within about 2 seconds, is playing a game within 2 taps, earns coins that still show when they come back to the lobby, and wants to try the next cabinet.

## 2. Goals, non-goals, anti-goals

**Goals**
- One site, one address. The three games live at `/vault`, `/brain` and `/superpower`.
- A shared **arcade wallet** (one currency) and a **trophy wall** fed by all three games.
- A 3D neon arcade lobby (Phase 2) on top of a fast 2D lobby (Phase 1).
- Mind Vault is back online. Its old link currently returns 404.

**Non-goals**
- Rewriting the games into one app. Each game stays in its own repo.
- Accounts, logins, online leaderboards, or a server of any kind (could come later).
- Web3/on-chain coins. Superpower's `BROskiWallet.js` stays dormant.

**Anti-goals** (these would count as failure even if everything technically works)
- SUPERPOWER ARCADE collecting a strengths profile, or sending anything, from anonymous TikTok visitors.
- Effects that strobe or flicker, given a public audience with possible photosensitivity.
- A lobby so heavy that a phone in the TikTok in-app browser shows a blank screen or crashes.
- Any secret or private file going public. Superpower's `.env` holds a Supabase **service-role secret**.

## 3. Current state (checked 2026-12-06)

| Game | Repo / branch | Tech | Live? | Saves |
|---|---|---|---|---|
| MIND VAULT | `-MIND-VAULT-ULTIMATE-GAME` @ `main` (v2 rebuild merged, plus 3 newer puzzles) | Vite + React 19 + R3F, built | ❌ `mind-vault-hazel.vercel.app` returns 404 | `mindVaultProgress.v2` (zustand): `crystals`, achievements, settings |
| BRAIN ARCADE | `-ULTIMATE-ADHD-BRAIN-ARCADE-` @ `main` | Plain JS, `style.css` committed, no build | ✅ GitHub Pages | **No saved coins at all.** Coins are visual particles only |
| SUPERPOWER ARCADE | `SUPERPOWER-ARCADE` @ `main` | Plain JS, no build, `node --test` | ❌ never deployed | `spa_run`, `spa_saved_run`, `spa_quest`, signal tracker, Wallet.js |

Facts that shape the design:
- None of the three uses absolute `/…` paths in HTML/JS. Mind Vault needs Vite `base: '/vault/'`.
- Superpower's root holds `.env`, `admin/`, `supabase/`, `.claude/`, `.superpowers/` and `tests/` next to `index.html`, so it **must be copied by allowlist**.
- Superpower's `vercel.json` sends `X-Frame-Options: DENY` → no iframes (and we don't want them anyway, see §5).
- Superpower's branch `feat/v3-polish-pack` holds 2 commits that aren't on `main`, including "zero third-party requests — vendor three.js, drop dead CDN tags". That's directly relevant to just-play mode. It lives in a worktree under the old `HperCore\SUPERPOWER-ARCADE` path (marked prunable).

## 4. Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A ✅ picked** | One arcade site serving each game's build under a subpath of the same address, plus a small shared "arcade bridge" | One wallet and trophy wall work because everything shares an address. Games stay in their own repos. Up-front work on the build pipeline |
| B | Merge everything into one app | Smoothest feel, but rewrites three codebases. Long and risky before anything is playable |
| C | A flashy menu page linking out to each game | Fast, but no shared wallet or trophies, and the games feel separate |

Lyndz picked **A** and **just-play mode** for Superpower (2026-12-06).

## 5. Design

### 5.1 Repo and hosting
- New repo **`HYPERFOCUS-ARCADE`** (folder `HperCore\Hyperfocus Gamess\HYPERFOCUS-ARCADE`), with its own `.hyperfocus.yml`.
- The lobby is a Vite + React + TypeScript app, so it can share R3F know-how with Mind Vault.
- **Build pipeline** (one script, run locally and in CI):
  1. Check out each game at a **pinned commit** listed in `games.json`.
  2. Mind Vault: `npm ci && vite build --base=/vault/` → `dist/vault/`.
  3. Brain Arcade: copy from an allowlist (`index.html app.js style.css agents/ systems/` plus any assets they reference) → `dist/brain/`.
  4. Superpower: copy from an allowlist (`index.html app.js style.css js/ data/ fonts/ vendor/`) → `dist/superpower/`.
  5. Inject the arcade bridge (§5.3) into each game.
  6. **Safety gate:** the build fails if `dist/` contains any `.env*`, `admin/`, `supabase/`, `.claude`, `.git`, or the string `SERVICE_ROLE`.
- **Host: Vercel** (Lyndz already has the `bro-skis` org there). One project, `hyperfocus-arcade`. Its security headers allow same-origin framing only.
- The old Mind Vault Vercel link: find out why it returns 404 in Phase 1, then either point it at the arcade or bring it back. The Brain Arcade GitHub Pages site stays as it is.

### 5.2 Moving between lobby and games
- **Full page loads, no iframes.** Two 3D scenes running at once can crash a phone, Superpower blocks framing, and the back button keeps working normally.
- The lobby → game transition is a fast 2D "power-on" flash, then the browser navigates to the game. Phase 2 adds a camera swoop into the cabinet before the flash.
- In arcade mode every game shows a floating **🕹️ Arcade** button, added by the bridge, that leads back to `/`. Coins earned in that game drop into the lobby wallet with a counter roll-up animation.

### 5.3 The arcade bridge (`/arcade-bridge.js`, ~2 KB, no dependencies)
- A single versioned localStorage key, `hfz_arcade.v1`: `{ playerName, coins, trophies: {id: unlockedAt}, settings: {reducedMotion, sound, highContrast}, lastGame, pendingCoins }`.
- API on `window.HFZArcade`: `earn(game, amount, reason)`, `unlockTrophy(id)`, `getSettings()`, `isArcade` (true when served under the arcade).
- **One currency: ⚡ Arcade Coins.** Rates (my call, easy to tune in one table): Mind Vault crystals 1:1. Brain Arcade gives a flat amount per game finished, scaled by score. Superpower gives coins per chamber cleared, scaled by its existing `Wallet.js` amount.
- Each game **keeps its own save** and only *reports* into the bridge. If the bridge is missing, every game runs exactly as it does today.
- Shared settings (reduced motion, sound, contrast) are set once in the lobby and read by each game where it already has an equivalent setting.

### 5.4 Per-game changes (small, each in its own repo, on a branch, via PR)
- **Mind Vault:** add `base` support, and in arcade mode call `earn()` when crystals are awarded and `unlockTrophy()` when an achievement unlocks. Read reduced-motion and sound from the bridge.
- **Brain Arcade:** call `earn()` when a game ends (today it has no saved coins, so this is new). Its "frozen on purpose" status gets lifted for this, and its manifest is updated.
- **Superpower: just-play mode.** In arcade mode, collection is **switched off, not just hidden**: no SignalTracker writes, no Lost Score moment, no ethics forks, no share or quest codes, no archetype or profile reveal, and `api.js` is never called. The run ends on a "you cleared the vault" card with coins. First, merge or port the 2 `feat/v3-polish-pack` commits (zero third-party requests).
  - **Verification:** a real arcade-mode run makes **zero network requests** beyond its own files (checked in headless Chrome), and the existing `node --test` suite stays green.
  - The full version (with profile and sharing) is untouched and only reachable outside the arcade.

### 5.5 Lobby: Phase 1 (2D, fast) and Phase 2 (3D neon arcade)
- **Phase 1:** a 2D neon lobby: three big animated cabinet cards in portrait layout, a coin counter, a trophy shelf, a settings cog, and a "new here?" one-line intro. CSS and canvas effects: neon glow, scanline overlay, parallax, particle bursts on tap, and sound after the first tap (WebAudio, synthesised like Mind Vault, no audio files).
- **Phase 2:** an R3F scene of a dark arcade room with three glowing cabinets showing looping attract-mode previews, bloom, a reflective floor, drifting dust, and a camera that swoops into the chosen cabinet. It loads **lazily behind the Phase 1 lobby**, which is shown instantly and stays as the fallback on weak devices, in reduced motion, or if WebGL fails.
- Effects budget (accessibility, non-negotiable):
  - no more than 3 flashes per second
  - no full-screen strobe or flicker
  - reduced motion (auto/on/off) honoured everywhere
  - targets of at least 56 px
  - nothing that needs reading in order to play

### 5.6 Phone and TikTok specifics
- Portrait first. Lobby first paint is under 2 s on a mid-range phone over 4G (target: lobby JS under 150 KB gzipped before the 3D chunk).
- Audio starts only after a tap.
- **Accepted limitation:** TikTok's in-app browser keeps its own storage, so a player's coins won't follow them into Safari or Chrome. An "open in browser" hint covers this.
- A share card (Phase 3): "⚡ 240 Arcade Coins · 🏆 5 trophies · hyperfocus-arcade link", with a link preview image for TikTok/WhatsApp.

## 6. Phases

1. **Playable arcade (ship first):** repo, build pipeline with safety gate, all three games at subpaths, bridge v1, Superpower just-play mode, Phase 1 2D lobby, deployed to Vercel with a live link.
2. **3D neon lobby:** the R3F cabinet room, swoop transitions, attract previews.
3. **Trophies and sharing:** cross-game trophies ("played all three", "100 coins"…), trophy wall, share card, link preview image, daily featured game.

**Progress (2026-12-06):**
- Phase 1 is live and merged (PR #1, re-pin #2).
- Phase 2 is live and merged (PR #3). Its spec is `2026-12-06-arcade-3d-room-design.md`, and Lyndz has tested it.
- Phase 3 is paused before design. Still open:
  - the purpose of trophies for visitors
  - the trophy list
  - the Brain Arcade Start→Finish coin loophole, to fix before coin-count trophies

Each phase is its own plan and its own set of PRs.

## 7. Calls made by Claude (open to correction)
- The currency name "⚡ Arcade Coins" and the conversion rates.
- Vercel as the host. Vite + React for the lobby.
- Paths `/vault`, `/brain`, `/superpower`.
- Phase 1 ships before any 3D work.
- The old Mind Vault link gets fixed or redirected to the arcade.

## 8. Left to the builder
- Exact cabinet art, colours and sound design, within the effects budget.
- How attract-mode previews are made (recorded clips vs live mini-renders); pick whichever is lighter.
- Trophy list contents for Phase 3.
