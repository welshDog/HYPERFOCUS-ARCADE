// Textures drawn in code: no image or font files, nothing fetched.
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'

const MONO = "900 64px ui-monospace, 'Cascadia Code', 'SF Mono', Menlo, Consolas, monospace"

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!]
}

function tex(c: HTMLCanvasElement): CanvasTexture {
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** Neon title for a cabinet marquee. */
export function marqueeTexture(title: string, hue: number): CanvasTexture {
  const [c, ctx] = canvas(512, 128)
  ctx.fillStyle = `hsl(${hue} 70% 8%)`
  ctx.fillRect(0, 0, 512, 128)
  ctx.font = MONO.replace('64px', title.length > 10 ? '50px' : '58px')
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.shadowColor = `hsl(${hue} 100% 60%)`
  ctx.shadowBlur = 24
  ctx.fillStyle = `hsl(${hue} 100% 82%)`
  ctx.fillText(title, 256, 66)
  ctx.shadowBlur = 0
  ctx.fillText(title, 256, 66)
  return tex(c)
}

/** "HYPERFOCUS ARCADE" in pink and cyan tubes for the back wall. */
export function signTexture(): CanvasTexture {
  const [c, ctx] = canvas(1024, 256)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const line = (text: string, y: number, size: number, hue: number) => {
    ctx.font = MONO.replace('64px', `${size}px`)
    ctx.shadowColor = `hsl(${hue} 100% 60%)`
    for (const blur of [40, 16, 0]) {
      ctx.shadowBlur = blur
      ctx.fillStyle = blur ? `hsl(${hue} 100% 62%)` : `hsl(${hue} 100% 90%)`
      ctx.fillText(text, 512, y)
    }
  }
  line('HYPERFOCUS', 92, 118, 320)
  line('A R C A D E', 196, 64, 190)
  return tex(c)
}

/** Faint neon grid for the plain floor (low/medium tiers). */
export function gridTexture(): CanvasTexture {
  const [c, ctx] = canvas(256, 256)
  ctx.fillStyle = '#06030c'
  ctx.fillRect(0, 0, 256, 256)
  ctx.strokeStyle = 'hsl(300 100% 55%)'
  ctx.globalAlpha = 0.45
  ctx.lineWidth = 3
  ctx.strokeRect(0, 0, 256, 256)
  const t = tex(c)
  t.wrapS = t.wrapT = RepeatWrapping
  t.repeat.set(14, 14)
  return t
}
