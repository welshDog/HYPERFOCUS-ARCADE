import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { CABINETS, GAME_NAMES, type Cabinet } from './cabinets'
import { useArcade, type MotionPref } from './useArcade'
import { Particles, type ParticlesHandle } from './fx/Particles'
import { sfx, setSoundEnabled, unlockAudio } from './fx/sound'
import { hasWebGL, rollUpFrames } from './lib'

const ROLL_MS = 900
const LAUNCH_MS = 420
const IN_APP = /TikTok|BytedanceWebview|musical_ly|Instagram|FBAN|FBAV/i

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
    const after = window.HFZArcade?.getState()
    const lastGame = after?.lastGame
    const pending = takePending()
    if (pending <= 0 || !after) { setShownCoins(after?.coins ?? 0); return }
    const target = after.coins
    const frames = rollUpFrames(target - pending, target, reduced)
    rolling.current = true
    setShownCoins(target - pending)
    setToast(`+${pending} ⚡ from ${lastGame ? GAME_NAMES[lastGame] : 'the arcade'}`)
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

  const launch = (c: Cabinet) => {
    if (launching) return
    unlockAudio()
    sfx.powerOn()
    setLaunching(c.id)
    window.setTimeout(() => { window.location.href = c.href }, reduced ? 0 : LAUNCH_MS)
  }

  // A cabinet left "launching" (back button restores the page from bfcache) must reset.
  useEffect(() => {
    const reset = (e: PageTransitionEvent) => { if (e.persisted) setLaunching(null) }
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
    <div className="arcade">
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
                  <a className="play" href={c.href} onClick={(e) => { e.preventDefault(); launch(c) }}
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
          <button key={c.id} className={i === active ? 'on' : ''} style={{ '--h': c.hue } as CSSProperties}
            aria-label={c.title} aria-current={i === active} onClick={() => scrollTo(i)} />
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
        <label className="setting">
          <span>High contrast</span>
          <input type="checkbox" role="switch" checked={props.highContrast} onChange={(e) => props.onChange({ highContrast: e.target.checked })} />
        </label>
      </div>
    </div>
  )
}
