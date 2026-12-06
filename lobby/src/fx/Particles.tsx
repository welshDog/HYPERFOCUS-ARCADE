import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'

export interface ParticlesHandle { burst(x: number, y: number, hue: number, count?: number): void }

interface P { x: number; y: number; vx: number; vy: number; life: number; max: number; hue: number; size: number; spark: boolean }

/** Ambient neon dust + coin bursts on one canvas. Not mounted at all under reduced motion. */
export const Particles = forwardRef<ParticlesHandle>(function Particles(_, ref) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const parts = useRef<P[]>([])

  useImperativeHandle(ref, () => ({
    burst(x, y, hue, count = 36) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2
        const s = 2 + Math.random() * 5
        parts.current.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 2, life: 0, max: 50 + Math.random() * 40,
          hue: hue + (Math.random() * 40 - 20), size: 1.5 + Math.random() * 2.5, spark: true })
      }
    },
  }))

  useEffect(() => {
    const c = canvas.current!
    const g = c.getContext('2d')
    if (!g) return
    let raf = 0
    let w = 0, h = 0
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const resize = () => {
      w = window.innerWidth; h = window.innerHeight
      c.width = w * dpr; c.height = h * dpr
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)
    const ambient = () => ({ x: Math.random() * w, y: h + 10, vx: (Math.random() - 0.5) * 0.3, vy: -(0.2 + Math.random() * 0.5),
      life: 0, max: 400 + Math.random() * 400, hue: [190, 275, 320][Math.floor(Math.random() * 3)], size: 0.8 + Math.random() * 1.6, spark: false })
    for (let i = 0; i < 40; i++) { const p = ambient(); p.y = Math.random() * h; parts.current.push(p) }

    const tick = () => {
      g.clearRect(0, 0, w, h)
      g.globalCompositeOperation = 'lighter'
      const ps = parts.current
      if (ps.filter((p) => !p.spark).length < 40 && Math.random() < 0.3) ps.push(ambient())
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i]
        p.life++
        p.x += p.vx; p.y += p.vy
        if (p.spark) { p.vy += 0.12; p.vx *= 0.98 }
        const k = 1 - p.life / p.max
        if (k <= 0 || p.y < -20) { ps.splice(i, 1); continue }
        const alpha = p.spark ? k : Math.min(1, p.life / 60) * k * 0.7
        g.fillStyle = `hsla(${p.hue}, 100%, 65%, ${alpha})`
        g.shadowColor = `hsla(${p.hue}, 100%, 60%, ${alpha})`
        g.shadowBlur = p.spark ? 12 : 8
        g.beginPath(); g.arc(p.x, p.y, p.size, 0, Math.PI * 2); g.fill()
      }
      raf = requestAnimationFrame(tick)
    }
    const onVis = () => { cancelAnimationFrame(raf); if (!document.hidden) raf = requestAnimationFrame(tick) }
    document.addEventListener('visibilitychange', onVis)
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); document.removeEventListener('visibilitychange', onVis) }
  }, [])

  return <canvas ref={canvas} className="particles" aria-hidden="true" data-testid="particles" />
})
