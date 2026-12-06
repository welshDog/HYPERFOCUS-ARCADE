# HYPERFOCUS ARCADE Phase 2: 3D Neon Arcade Room (Design)

Date: 2026-12-06 · Status: APPROVED by Lyndz 2026-12-06 (execution: native) · Parent spec: `2026-12-06-hyperfocus-arcade-design.md` §5.5

## 1. Intent
Turn the lobby into a real place: a dark 3D arcade room where the three games stand as glowing cabinets with live previews on their screens. Players swipe to glide between the cabinets, tap one, and the camera swoops into its screen before the game opens. It should be the moment people screen-record for TikTok.

**Who it's for:** the same as Phase 1. Friends and TikTok visitors, mostly on phones, often inside TikTok's in-app browser.

**Success:** on a mid-range phone, the room fades in within about 3 s of the 2D lobby, runs smoothly (target 50+ fps, never stuck), and it's obvious how to move and play without reading anything.

## 2. Goals, non-goals, anti-goals
**Goals**
- The room is the menu (Lyndz picked option A): swipe or drag, arrow keys, or tapping a dot glides the camera between cabinets. Tapping the facing cabinet or the PLAY button runs the swoop, then opens the game.
- Live, distinct previews on each cabinet screen: the vault cube, the brain memory grid, the superpower bolt with rings.
- Bloom glow, a reflective floor, drifting neon dust, per-cabinet coloured light, and a neon "HYPERFOCUS ARCADE" sign on the back wall.
- Automatic quality steps, with a graceful fallback to the 2D lobby.

**Non-goals**
- Walking around freely or first-person controls.
- Any 3D model, texture, HDR or font **files**. Everything is generated in code.
- Changes to the games, the bridge or the wallet.

**Anti-goals** (these would count as failure even if it "works")
- A slower first screen. The 2D lobby must still paint first, at under 150 KB gzipped.
- Any request to a third-party server. That rules out drei `<Text>` with its default font CDN, `<Environment>` presets, and remote textures.
- Strobing or flicker, or anything that breaks calm motion (reduced motion = no 3D room at all).
- A phone overheating or freezing in the room. It must step down, and as a last resort fall back to 2D.
- Making the menu harder to use than 2D. The real buttons (PLAY, dots, wallet, settings) stay as normal 2D buttons.

## 3. Approaches considered (Lyndz picked 1)
| | Approach | Trade-off |
|---|---|---|
| **1 ✅** | A lazy-loaded R3F room inside the current lobby, layered over the 2D lobby, with procedural cabinets, canvas-texture previews and quality tiers | Reuses Phase 1's wallet, settings, gates and fallback. The most work in one place |
| 2 | A separate `/room` page | Simpler in isolation, but two lobbies to keep in sync, plus an extra page load |
| 3 | A pre-rendered video with tap hotspots | Smooth on any phone, but not truly interactive. No real swipe, and the previews can't react |

## 4. Design

### 4.1 When the room appears
- The 2D lobby renders exactly as today. Then the lobby decides whether to load the room chunk (`React.lazy`). It does so only when **all** of these hold:
  - `hasWebGL(document)`
  - not `reduced` (Calm motion, whether set or from the OS)
  - not `navigator.connection?.saveData`
  - the lobby-only setting **"3D room"** is not Off
- That setting is a new row in the settings sheet: `Auto` / `Off`. It's stored in a lobby-only key, `hfz_lobby.v1`, with `{ room: 'auto' | 'off' }` wrapped in try/catch. It is deliberately **not** in the shared bridge, because it means nothing to the games.
- While the chunk loads and the first frame renders, the 2D lobby stays fully usable. The room canvas fades in over 600 ms once its first frame has rendered. At that point the 2D cabinet row becomes visually hidden but stays in the accessibility tree, and the room's 2D overlay appears.
- If the room unmounts (fallback or setting Off), the 2D row comes back instantly with no reload.

### 4.2 Layout of the room
- The three cabinets stand on a gentle **arc**, 3 units from a central pivot, at angles −32°, 0° and +32°. Order: vault, brain, superpower, the same as `CABINETS`.
- The camera sits on the inside of the arc facing the focused cabinet. Focusing cabinet *i* rotates the camera rig around the pivot to that cabinet's angle. Movement is damped (critically damped spring, ~450 ms to settle), with a slight idle sway of ±0.6° over 8 s.
- Back wall: a canvas-texture neon sign reading "HYPERFOCUS ARCADE" (drawn with the same mono stack as the 2D wordmark), with emissive tubes in pink and cyan.
- Floor: `MeshReflectorMaterial` (drei) with a faint neon grid on high tier. On lower tiers, a plain dark plane with the grid baked into a canvas texture.
- Dust: about 300 `Points` drifting upward in the three cabinet hues (150 on medium, 0 on low).
- Lights: low ambient, plus one coloured point light per cabinet (its hue) and a soft key light.

### 4.3 Cabinets, built from code
- Each cabinet is a group of boxes and simple shapes:
  - body
  - a slanted marquee header with an emissive title drawn on a `CanvasTexture`
  - a recessed screen
  - a control deck with a joystick (sphere on a cylinder) and two buttons
  - an emissive edge trim in the cabinet's hue (`hsl(hue 100% 62%)`, the same `hue` values as `CABINETS`)
- Screen: a `CanvasTexture` (256×208) repainted each frame by that game's **preview painter**, with a scanline overlay drawn in the same canvas:
  - `vault`: a wireframe cube rotating in 2D projection, violet glow
  - `brain`: a 3×3 grid lighting cells in the Phase 1 attract order
  - `superpower`: a gold bolt with expanding rings
- Painters are pure functions, `paint(ctx, tMs, hue)`, in `room/screens.ts`, so they can be tested headless with a fake context. Unfocused cabinets repaint at 15 fps and the focused one at 30 fps (performance).
- Mind Vault on a device without WebGL never reaches the room (§4.1), so there's no "blocked" state in 3D.

### 4.4 Moving and choosing
- **Swipe/drag:** a horizontal drag on the canvas of more than 40 px (or a fling faster than 0.35 px/ms) moves focus by ±1, clamped to the ends. Vertical page movement isn't affected (`touch-action: pan-y` on the canvas).
- **Tap:** tapping a cabinet that isn't focused focuses it. Tapping the focused cabinet runs **launch**. Picking uses R3F raycasting on the cabinet group.
- **Keys:** ← / → move focus. Enter runs launch when the canvas or overlay has focus.
- **2D overlay** (normal React DOM over the canvas):
  - the existing header (wallet, trophies, settings)
  - the focused cabinet's title and tagline
  - a big **PLAY {TITLE}** button, at least 60 px high, in the cabinet's hue
  - the dots, which are now driven by the room focus
  - everything keeps its accessible names, and the PLAY button runs launch
- **Launch (the swoop):**
  1. The camera dollies from its rail position to 0.35 units in front of the focused screen over **700 ms** (ease-in-out cubic), while FOV narrows from 50° to 38°.
  2. In the last 250 ms that screen's emissive intensity ramps up (a single bloom, scoped to the screen; it's the only flash).
  3. `sfx.powerOn()` plays at the start, the same as the 2D power-on.
  4. Navigation to `href` happens at 700 ms. On a bfcache return (`pageshow` with `persisted`) the camera resets to the rail.

### 4.5 Quality tiers and fallback
- Tiers:
  - `high`: reflector floor, bloom, dust 300, dpr up to 2
  - `medium`: plain floor, bloom, dust 150, dpr up to 1.5
  - `low`: plain floor, no bloom, dust 0, dpr 1
- **Start tier:** `high` when `matchMedia('(pointer: fine)')` and the window is wider than 900 px, otherwise `medium`.
- drei `<PerformanceMonitor>` watches fps:
  - `onDecline` steps down one tier
  - `onIncline` steps up one tier, never above the start tier
  - when it declines while already on `low` (`flipflops`/limit reached), it calls `onGiveUp()`. The lobby then unmounts the room, shows the 2D lobby, and remembers `room: 'off'` for this **session only** (a module variable, not saved), so the next visit tries again.
- Tier logic is a pure reducer, `nextTier(current, event, startTier)`, in `room/quality.ts`, unit-tested.
- The room pauses rendering (`frameloop="never"`) while `document.hidden`.

### 4.6 Bundle and dependencies
- Add the same majors Mind Vault uses: `three@^0.182`, `@react-three/fiber@^9`, `@react-three/drei@^10`, `@react-three/postprocessing@^3`, `postprocessing@^6`.
- Import drei components individually (tree-shaken). Use no drei component that fetches assets.
- **Budgets:** the initial lobby JS stays under 150 KB gzipped (unchanged path). The lazy room chunk(s) total under 320 KB gzipped. A build-time check (`scripts/lib/budget.mjs`) fails the build if either is exceeded.
- The safety gate and the "zero third-party requests" smoke rule apply to `/` as well.

### 4.7 Accessibility and the effects budget
- The canvas is `aria-hidden`. All meaning lives in the 2D overlay.
- At most 1 flash per launch. No strobe or flicker. The dust and sway are slow.
- Calm motion means no room at all, so all motion goes.
- High contrast in the room brightens cabinet trim and overlay text, and turns off dust.

## 5. Testing
- **Unit:** `nextTier` (every transition, never above the start tier, give-up from `low`), `focusFromSwipe(dx, vx, current, count)` (thresholds, clamping), the painters (they draw without throwing on a fake 2D context at t = 0, 1000 and 5000 ms, and use the hue), and the room gate `shouldLoadRoom({ webgl, reduced, saveData, pref })`.
- **Smoke** (headless Chrome, SwiftShader WebGL):
  - on a desktop viewport the room canvas mounts and the 2D row becomes visually hidden
  - a drag left moves focus to brain, and the overlay title updates
  - PLAY navigates to `/brain/`
  - no WebGL, reduced motion and "3D room: Off" each keep the 2D lobby (no canvas)
  - no requests leave the site origin
  - existing Phase 1 checks stay green
- **Visual:** screenshots of the room at 390×844 and 1440×900, checked by eye before shipping, including the share image (`og.png` re-rendered from the room).

## 6. Calls made by Claude (open to correction)
- Arc layout and angles, swoop timing (700 ms), and the tier definitions.
- The "3D room: Auto/Off" setting is lobby-only, and a give-up lasts only for the current session.
- Previews are canvas-drawn 2D, not live 3D.
- `og.png` is re-rendered from the 3D room.
- Budgets: 150 KB initial and 320 KB for the room.

## 7. Left to the builder
Exact materials, light intensities, neon sign styling, dust motion, and cabinet proportions, within the effects budget and tier limits.
