import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { CABINETS, GAME_NAMES, type Cabinet } from './cabinets'
import { useArcade, type MotionPref } from './useArcade'
import { Particles, type ParticlesHandle } from './fx/Particles'
import { sfx, setSoundEnabled, unlockAudio } from './fx/sound'
import { hasWebGL, rollUpFrames } from './lib'
import { readLobbyPref, shouldLoadRoom, writeLobbyPref, type RoomPref } from './room/logic'

const RoomLazy = lazy(() => import('./room/Room'))
const SWOOP_MS = 700
/** The room gave up (slow phone or lost GPU) earlier in this visit: stay 2D until the next visit. */
let sessionGaveUp = false
/** If the room's download or WebGL start fails, drop it and keep the 2D lobby (never a blank page). */
class RoomBoundary extends Component<{ onError(): void; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { this.props.onError() }
  render() { return this.state.failed ? null : this.props.children }
}
const lobbyStorage = (): Storage | null => { try { return window.localStorage } catch { return null } }

const ROLL_MS = 900
const LAUNCH_MS = 420
const IN_APP = /TikTok|BytedanceWebview|musical_ly|Instagram|FBAN|FBAV/i

/** Reads ?gift=… once and removes it from the address bar so a refresh or a shared link looks clean. */
function takeGiftParam(): string | null {
  try {
    const url = new URL(window.location.href)
    const gift = url.searchParams.get('gift')
    if (gift === null) return null
    url.searchParams.delete('gift')
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
    return gift
  } catch {
    return null
  }
}

export default function App() {
  const { state, reduced, setSettings, takePending } = useArcade()
  const [shownCoins, setShownCoins] = useState(state.coins)
  const [toast, setToast] = useState<string | null>(null)
  const [launching, setLaunching] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [hintDismissed, setHintDismissed] = useState(false)
  const particles = useRef<ParticlesHandle>(null)
  const wallet = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const webgl = useMemo(() => hasWebGL(document), [])
  const inApp = useMemo(() => IN_APP.test(navigator.userAgent), [])
  const trophyCount = Object.keys(state.trophies).length
  const [roomPref, setRoomPref] = useState<RoomPref>(() => readLobbyPref(lobbyStorage()))
  const [roomGone, setRoomGone] = useState(sessionGaveUp)
  const [roomReady, setRoomReady] = useState(false)
  const [focus, setFocus] = useState(1)
  const saveData = useMemo(() => Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData), [])
  const wantRoom = shouldLoadRoom({ webgl, reduced, saveData, pref: roomPref, gaveUp: roomGone })
  const roomOn = wantRoom && roomReady
  useEffect(() => { if (!wantRoom) setRoomReady(false) }, [wantRoom])
  const giveUp = useCallback(() => { sessionGaveUp = true; setRoomGone(true) }, [])

  useEffect(() => setSoundEnabled(state.settings.sound), [state.settings.sound])
  useEffect(() => {
    document.documentElement.classList.toggle('hc', state.settings.highContrast)
    document.documentElement.classList.toggle('calm', reduced)
  }, [state.settings.highContrast, reduced])

  // Audio may only start after a gesture (mobile + TikTok in-app browsers).
  useEffect(() => {
    const unlock = () => unlockAudio()
    window.addEventListener('pointerdown', unlock, { once: true })
    return () => window.removeEventListener('pointerdown', unlock)
  }, [])

  const burstAtWallet = useCallback((count = 36) => {
    const r = wallet.current?.getBoundingClientRect()
    if (r) particles.current?.burst(r.left + r.width / 2, r.top + r.height / 2, 48, count)
  }, [])

  // Coins earned in a game since the last lobby visit roll up into the wallet.
  const rolled = useRef(false)
  const rolling = useRef(false)
  useEffect(() => {
    if (rolled.current) return
    rolled.current = true
    const gift = takeGiftParam()
    const giftCoins = gift && window.HFZArcade?.isGift?.(gift) ? window.HFZArcade.claimGift?.(gift) ?? 0 : null
    if (giftCoins === 0) {
      setToast('🐾 Bonus already claimed')
      window.setTimeout(() => setToast(null), 3600)
    }
    const after = window.HFZArcade?.getState()
    const lastGame = after?.lastGame
    const pending = takePending()
    if (pending <= 0 || !after) { setShownCoins(after?.coins ?? 0); return }
    const target = after.coins
    const frames = rollUpFrames(target - pending, target, reduced)
    rolling.current = true
    setShownCoins(target - pending)
    setToast(giftCoins ? `🐾 WelshDog bonus +${pending} ⚡` : `+${pending} ⚡ from ${lastGame ? GAME_NAMES[lastGame] : 'the arcade'}`)
    const step = ROLL_MS / frames.length
    frames.forEach((v, i) => {
      window.setTimeout(() => {
        setShownCoins(v)
        if (i % 3 === 0) sfx.coin(i / 3)
        if (i === 0) burstAtWallet(24)
        if (i === frames.length - 1) { burstAtWallet(48); rolling.current = false }
      }, 350 + i * step)
    })
    window.setTimeout(() => setToast(null), 3600)
    // No cleanup: the roll-up runs once per visit (the ref guard survives StrictMode's re-run).
  }, [takePending, reduced, burstAtWallet])

  // Coins earned in another tab show up live (but never interrupt a roll-up).
  useEffect(() => { if (!rolling.current) setShownCoins(state.coins) }, [state.coins])

  const launchingRef = useRef(false)
  const launch = (c: Cabinet) => {
    if (launchingRef.current) return
    launchingRef.current = true
    unlockAudio()
    sfx.powerOn()
    setLaunching(c.id)
    window.setTimeout(() => { window.location.href = c.href }, reduced ? 0 : roomOn ? SWOOP_MS : LAUNCH_MS)
  }

  // In the room, the arrow keys glide between cabinets.
  useEffect(() => {
    if (!roomOn || settingsOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (launchingRef.current) return
      if (e.key === 'ArrowRight') setFocus((f) => Math.min(CABINETS.length - 1, f + 1))
      else if (e.key === 'ArrowLeft') setFocus((f) => Math.max(0, f - 1))
      else return
      sfx.blip()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [roomOn, settingsOpen])

  // A cabinet left "launching" (back button restores the page from bfcache) must reset.
  useEffect(() => {
    const reset = (e: PageTransitionEvent) => { if (e.persisted) { launchingRef.current = false; setLaunching(null) } }
    window.addEventListener('pageshow', reset)
    return () => window.removeEventListener('pageshow', reset)
  }, [])

  const onScroll = () => {
    const el = track.current
    if (!el) return
    const card = el.firstElementChild as HTMLElement | null
    if (!card) return
    setActive(Math.round(el.scrollLeft / (card.offsetWidth + 16)))
  }
  const scrollTo = (i: number) => {
    const el = track.current
    const card = el?.children[i] as HTMLElement | undefined
    if (el && card) el.scrollTo({ left: card.offsetLeft - (el.clientWidth - card.offsetWidth) / 2, behavior: reduced ? 'auto' : 'smooth' })
    sfx.blip()
  }

  return (
    <div className={`arcade${roomOn ? ' room-on' : ''}`}>
      {wantRoom && (
        <div className="room-layer">
          <RoomBoundary onError={giveUp}>
          <Suspense fallback={null}>
            <RoomLazy focus={focus} onFocus={(i) => { if (!launchingRef.current) { setFocus(i); sfx.blip() } }}
              launching={launching !== null} onLaunch={() => launch(CABINETS[focus])}
              onReady={() => setRoomReady(true)} onGiveUp={giveUp} highContrast={state.settings.highContrast} />
          </Suspense>
          </RoomBoundary>
        </div>
      )}
      <div className="floor" aria-hidden="true" />
      <div className="sun" aria-hidden="true" />
      {!reduced && <Particles ref={particles} />}
      <div className="scanlines" aria-hidden="true" />

      <header className="top">
        <div className="pills">
          <div className="pill wallet" ref={wallet} aria-live="polite" aria-label={`${shownCoins} Arcade Coins`}>
            <span className="bolt" aria-hidden="true">⚡</span>
            <span className="num" data-testid="coins">{shownCoins}</span>
          </div>
          <div className="pill trophies" aria-label={`${trophyCount} trophies`}>
            <span aria-hidden="true">🏆</span><span className="num">{trophyCount}</span>
          </div>
          <button className="pill cog" aria-label="Settings" onClick={() => { sfx.toggle(); setSettingsOpen(true) }}>⚙️</button>
        </div>
        <h1 className="wordmark">
          <span className="w1" data-text="HYPERFOCUS">HYPERFOCUS</span>
          <span className="w2">ARCADE</span>
        </h1>
        <p className="intro">3 games. 1 wallet. Tap a cabinet.</p>
      </header>

      {toast && <div className="toast" role="status">{toast}</div>}

      {inApp && !hintDismissed && (
        <div className="hint">
          <span>Open in your browser to keep your coins between visits.</span>
          <button aria-label="Dismiss" onClick={() => setHintDismissed(true)}>✕</button>
        </div>
      )}

      {roomOn && (
        <section className="room-ui" style={{ '--h': CABINETS[focus].hue } as CSSProperties} aria-label="Cabinet you're facing">
          <h2 className="room-title" data-testid="room-title">{CABINETS[focus].title}</h2>
          <p className="room-tagline">{CABINETS[focus].tagline}</p>
          <a className="play room-play" href={CABINETS[focus].href} data-testid="room-play"
            aria-label={`Play ${CABINETS[focus].title}`}
            onClick={(e) => { e.preventDefault(); launch(CABINETS[focus]) }}>
            <span className="coin-slot" aria-hidden="true" />PLAY {CABINETS[focus].title}
          </a>
          <p className="room-hint" aria-hidden="true">swipe to look around</p>
        </section>
      )}

      <main className="row" ref={track} onScroll={onScroll}>
        {CABINETS.map((c, i) => {
          const blocked = c.needsWebGL && !webgl
          return (
            <article key={c.id} className={`cab cab-${c.id}${launching === c.id ? ' launching' : ''}${i === 1 ? ' center' : ''}`}
              style={{ '--h': c.hue } as CSSProperties} aria-labelledby={`t-${c.id}`}>
              <div className="marquee"><h2 id={`t-${c.id}`}>{c.title}</h2></div>
              <div className="bezel">
                <div className="screen">
                  <Attract id={c.id} />
                  <div className="crt" aria-hidden="true" />
                </div>
              </div>
              <div className="deck">
                <p className="tagline">{c.tagline}</p>
                <div className="controls" aria-hidden="true">
                  <span className="stick" /><span className="btn-a" /><span className="btn-b" />
                </div>
                {blocked ? (
                  <p className="blocked" data-testid={`blocked-${c.id}`}>📱 This one needs a newer phone or browser</p>
                ) : (
                  <a className="play" href={c.href} tabIndex={roomOn ? -1 : undefined} onClick={(e) => { e.preventDefault(); launch(c) }}
                    aria-label={`Play ${c.title}`} data-testid={`play-${c.id}`}>
                    <span className="coin-slot" aria-hidden="true" />PLAY
                  </a>
                )}
                <p className="hook">{c.hook}</p>
              </div>
            </article>
          )
        })}
      </main>

      <nav className="dots" aria-label="Choose a cabinet">
        {CABINETS.map((c, i) => (
          <button key={c.id} className={i === (roomOn ? focus : active) ? 'on' : ''} style={{ '--h': c.hue } as CSSProperties}
            aria-label={c.title} aria-current={i === (roomOn ? focus : active)}
            onClick={() => { if (roomOn) { if (!launchingRef.current) { setFocus(i); sfx.blip() } } else scrollTo(i) }} />
        ))}
      </nav>

      <footer className="foot">
        <p>Your coins stay on this device. Nothing to sign up for.</p>
        <p className="by">a <b>HYPERFOCUS ZONE</b> joint</p>
      </footer>

      {settingsOpen && (
        <SettingsSheet
          motion={state.settings.reducedMotion}
          sound={state.settings.sound}
          highContrast={state.settings.highContrast}
          room={roomPref}
          onRoom={(v) => { sfx.toggle(); writeLobbyPref(lobbyStorage(), v); setRoomPref(v) }}
          onChange={(p) => { sfx.toggle(); setSettings(p) }}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  )
}

function Attract({ id }: { id: Cabinet['id'] }) {
  if (id === 'vault') {
    return (
      <div className="att att-vault" aria-hidden="true">
        <div className="cube">
          {['f', 'b', 'l', 'r', 't', 'd'].map((f) => <i key={f} className={`face ${f}`} />)}
        </div>
      </div>
    )
  }
  if (id === 'brain') {
    return (
      <div className="att att-brain" aria-hidden="true">
        {[4, 0, 8, 2, 6, 1, 7, 3, 5].map((order, i) => <i key={i} style={{ '--o': order } as CSSProperties} />)}
      </div>
    )
  }
  return (
    <div className="att att-super" aria-hidden="true">
      <i className="ring r1" /><i className="ring r2" /><i className="ring r3" />
      <svg viewBox="0 0 24 24" className="zap"><path d="M13 2 4 14h7l-1 8 9-12h-7z" /></svg>
    </div>
  )
}

function SettingsSheet(props: {
  motion: MotionPref; sound: boolean; highContrast: boolean
  room: RoomPref; onRoom(v: RoomPref): void
  onChange(p: { reducedMotion?: MotionPref; sound?: boolean; highContrast?: boolean }): void
  onClose(): void
}) {
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') props.onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [props])
  return (
    <div className="sheet-wrap" onClick={props.onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Arcade settings" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>Settings</h2>
          <button ref={closeRef} className="x" aria-label="Close settings" onClick={props.onClose}>✕</button>
        </div>
        <p className="sheet-note">These follow you into every game.</p>
        <div className="setting">
          <span>Calm motion</span>
          <div className="seg" role="radiogroup" aria-label="Calm motion">
            {(['auto', 'on', 'off'] as MotionPref[]).map((m) => (
              <button key={m} role="radio" aria-checked={props.motion === m} className={props.motion === m ? 'on' : ''}
                onClick={() => props.onChange({ reducedMotion: m })}>{m === 'auto' ? 'Auto' : m === 'on' ? 'On' : 'Off'}</button>
            ))}
          </div>
        </div>
        <label className="setting">
          <span>Sound</span>
          <input type="checkbox" role="switch" checked={props.sound} onChange={(e) => props.onChange({ sound: e.target.checked })} />
        </label>
        <div className="setting">
          <span>3D room</span>
          <div className="seg" role="radiogroup" aria-label="3D room">
            {(['auto', 'off'] as RoomPref[]).map((m) => (
              <button key={m} role="radio" aria-checked={props.room === m} className={props.room === m ? 'on' : ''}
                data-testid={`room-${m}`} onClick={() => props.onRoom(m)}>{m === 'auto' ? 'Auto' : 'Off'}</button>
            ))}
          </div>
        </div>
        <label className="setting">
          <span>High contrast</span>
          <input type="checkbox" role="switch" checked={props.highContrast} onChange={(e) => props.onChange({ highContrast: e.target.checked })} />
        </label>
      </div>
    </div>
  )
}
