// Tiny WebAudio synth: no audio files. The context is only created after a user gesture.
let ctx: AudioContext | null = null
let enabled = true

export function setSoundEnabled(on: boolean) { enabled = on }

export function unlockAudio() {
  if (ctx) { void ctx.resume(); return }
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return
  try { ctx = new AC() } catch { ctx = null }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType, gain: number, slideTo?: number) {
  if (!ctx || !enabled) return
  const t0 = ctx.currentTime + start
  const osc = ctx.createOscillator()
  const g = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t0)
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur)
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  osc.connect(g).connect(ctx.destination)
  osc.start(t0)
  osc.stop(t0 + dur + 0.02)
}

export const sfx = {
  blip: () => tone(880, 0, 0.07, 'square', 0.05),
  select: () => { tone(523, 0, 0.08, 'square', 0.05); tone(784, 0.06, 0.1, 'square', 0.05) },
  coin: (step = 0) => { const f = 988 * Math.pow(2, Math.min(step, 12) / 24); tone(f, 0, 0.06, 'square', 0.04); tone(f * 1.335, 0.05, 0.12, 'square', 0.04) },
  powerOn: () => { tone(110, 0, 0.35, 'sawtooth', 0.06, 880); tone(1760, 0.28, 0.12, 'sine', 0.05) },
  toggle: () => tone(660, 0, 0.05, 'triangle', 0.06),
}
