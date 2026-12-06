// The 3D neon arcade room. Loaded lazily by App; everything it shows is also in the 2D overlay.
import { useEffect, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { PerformanceMonitor } from '@react-three/drei'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import { CABINETS } from '../cabinets'
import { focusFromSwipe, isTap, nextTier, startTier, TIER_SPEC, type Tier } from './logic'
import { Cabinet3D } from './Cabinet3D'
import { CameraRig } from './CameraRig'
import { Stage } from './Stage'

export interface RoomProps {
  focus: number
  onFocus(i: number): void
  launching: boolean
  onLaunch(): void
  onReady(): void
  onGiveUp(): void
  highContrast: boolean
}

function FirstFrame({ onReady }: { onReady(): void }) {
  const done = useRef(false)
  useFrame(() => {
    if (done.current) return
    done.current = true
    requestAnimationFrame(onReady) // after this frame is on screen
  })
  return null
}

// `?room-stay` keeps the room even when frames are slow (headless checks run on a software GPU).
const STAY = typeof location !== 'undefined' && new URLSearchParams(location.search).has('room-stay')

export default function Room(props: RoomProps) {
  const start = useRef<Tier>(startTier(matchMedia('(pointer: fine)').matches, innerWidth))
  const [tier, setTier] = useState<Tier>(start.current)
  const [hidden, setHidden] = useState(document.hidden)
  const spec = TIER_SPEC[tier]
  const latest = useRef(props)
  latest.current = props
  const tapped = useRef(false)

  useEffect(() => {
    const on = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])

  // Swipe vs tap. The tap decision is made on pointerup, before the canvas' click reaches a cabinet.
  const down = useRef<{ x: number; y: number; t: number } | null>(null)
  useEffect(() => {
    const up = (e: PointerEvent) => {
      const d = down.current
      down.current = null
      if (!d) return
      const dx = e.clientX - d.x, dy = e.clientY - d.y, ms = Math.max(1, e.timeStamp - d.t)
      tapped.current = isTap(dx, dy, ms)
      const p = latest.current
      if (tapped.current || p.launching) return
      if (Math.abs(dx) < Math.abs(dy)) return // vertical: let the page scroll
      const next = focusFromSwipe(dx, dx / ms, p.focus, CABINETS.length)
      if (next !== p.focus) p.onFocus(next)
    }
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', () => { down.current = null })
    return () => window.removeEventListener('pointerup', up)
  }, [])

  const onTap = (i: number) => {
    const p = latest.current
    if (!tapped.current || p.launching) return
    tapped.current = false
    if (i === p.focus) p.onLaunch()
    else p.onFocus(i)
  }

  const step = (ev: 'decline' | 'incline') => {
    const n = nextTier(tier, ev, start.current)
    if (n === 'giveup') { if (!STAY) latest.current.onGiveUp() }
    else if (n !== tier) setTier(n)
  }

  return (
    <div className="room-canvas" aria-hidden="true"
      onPointerDown={(e) => { down.current = { x: e.clientX, y: e.clientY, t: e.timeStamp } }}>
      <Canvas
        dpr={[1, spec.dpr]}
        frameloop={hidden ? 'never' : 'always'}
        camera={{ fov: 50, near: 0.05, far: 40, position: [0, 1.3, 1] }}
        gl={{ antialias: tier !== 'low', powerPreference: 'high-performance' }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); latest.current.onGiveUp() })
        }}
      >
        <PerformanceMonitor onDecline={() => step('decline')} onIncline={() => step('incline')} flipflops={4} />
        <Stage reflector={spec.reflector} dust={props.highContrast ? 0 : spec.dust} />
        {CABINETS.map((c, i) => (
          <Cabinet3D key={c.id} cab={c} index={i} focused={i === props.focus} launching={props.launching}
            highContrast={props.highContrast} onTap={onTap} />
        ))}
        <CameraRig focus={props.focus} launching={props.launching} />
        {spec.bloom && (
          <EffectComposer multisampling={0}>
            <Bloom luminanceThreshold={0.6} intensity={0.9} mipmapBlur />
          </EffectComposer>
        )}
        <FirstFrame onReady={props.onReady} />
      </Canvas>
    </div>
  )
}
