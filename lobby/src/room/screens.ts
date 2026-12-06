// Live previews for the cabinet screens. Plain 2D canvas drawing, repainted into a CanvasTexture.

export const SCREEN_W = 256;
export const SCREEN_H = 208;

type Ctx = CanvasRenderingContext2D;
export type Painter = (ctx: Ctx, tMs: number, hue: number) => void;

export function drawScanlines(ctx: Ctx, w: number, h: number): void {
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
}

function background(ctx: Ctx, hue: number): void {
  ctx.fillStyle = `hsl(${hue} 60% 5%)`;
  ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
  const g = ctx.createRadialGradient(SCREEN_W / 2, SCREEN_H / 2, 10, SCREEN_W / 2, SCREEN_H / 2, SCREEN_W * 0.7);
  g.addColorStop(0, `hsla(${hue}, 90%, 40%, 0.35)`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
}

const CUBE: [number, number, number][] = [
  [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
  [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1],
];
const EDGES = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];

const vault: Painter = (ctx, t, hue) => {
  background(ctx, hue);
  const a = ((t / 1000) * 40 * Math.PI) / 180; // 40 degrees a second
  const b = a * 0.6;
  const pts = CUBE.map(([x, y, z]) => {
    const x1 = x * Math.cos(a) - z * Math.sin(a);
    const z1 = x * Math.sin(a) + z * Math.cos(a);
    const y1 = y * Math.cos(b) - z1 * Math.sin(b);
    const z2 = y * Math.sin(b) + z1 * Math.cos(b);
    const s = 120 / (z2 + 4);
    return [SCREEN_W / 2 + x1 * s, SCREEN_H / 2 + y1 * s];
  });
  ctx.lineWidth = 3;
  ctx.shadowBlur = 14;
  ctx.shadowColor = `hsl(${hue} 100% 65%)`;
  ctx.strokeStyle = `hsl(${hue} 100% 72%)`;
  ctx.beginPath();
  for (const [i, j] of EDGES) {
    ctx.moveTo(pts[i][0], pts[i][1]);
    ctx.lineTo(pts[j][0], pts[j][1]);
  }
  ctx.stroke();
  ctx.shadowBlur = 0;
  drawScanlines(ctx, SCREEN_W, SCREEN_H);
};

const ORDER = [4, 0, 8, 2, 6, 1, 7, 3, 5];
export function litCell(tMs: number): number {
  return ORDER[Math.floor(tMs / 400) % ORDER.length];
}

const brain: Painter = (ctx, t, hue) => {
  background(ctx, hue);
  const lit = litCell(t);
  const size = 46, gap = 10;
  const x0 = (SCREEN_W - (size * 3 + gap * 2)) / 2;
  const y0 = (SCREEN_H - (size * 3 + gap * 2)) / 2;
  for (let i = 0; i < 9; i++) {
    const on = i === lit;
    ctx.shadowBlur = on ? 18 : 0;
    ctx.shadowColor = `hsl(${hue} 100% 65%)`;
    ctx.fillStyle = on ? `hsl(${hue} 100% 66%)` : `hsl(${hue} 50% 16%)`;
    ctx.fillRect(x0 + (i % 3) * (size + gap), y0 + Math.floor(i / 3) * (size + gap), size, size);
  }
  ctx.shadowBlur = 0;
  drawScanlines(ctx, SCREEN_W, SCREEN_H);
};

const BOLT: [number, number][] = [[8, -46], [-20, 6], [-2, 6], [-10, 46], [22, -8], [3, -8], [14, -46]];

const superpower: Painter = (ctx, t, hue) => {
  background(ctx, hue);
  const cx = SCREEN_W / 2, cy = SCREEN_H / 2;
  ctx.lineWidth = 3;
  for (let r = 0; r < 3; r++) {
    const p = ((t / 3000) + r / 3) % 1; // each ring expands over 3 s
    ctx.strokeStyle = `hsla(${hue}, 100%, 70%, ${(1 - p) * 0.8})`;
    ctx.beginPath();
    ctx.arc(cx, cy, 20 + p * 90, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.shadowBlur = 20;
  ctx.shadowColor = 'hsl(45 100% 60%)';
  ctx.fillStyle = 'hsl(45 100% 62%)';
  ctx.beginPath();
  BOLT.forEach(([x, y], i) => (i ? ctx.lineTo(cx + x, cy + y) : ctx.moveTo(cx + x, cy + y)));
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  drawScanlines(ctx, SCREEN_W, SCREEN_H);
};

export const PAINTERS: Record<'vault' | 'brain' | 'superpower', Painter> = { vault, brain, superpower };
