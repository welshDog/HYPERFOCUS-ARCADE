// Pure helpers for the lobby (unit-tested with node --experimental-strip-types).

/** Counter frames from `from` to `to`: at most 30 strictly increasing integers, eased out. */
export function rollUpFrames(from: number, to: number, reduced: boolean): number[] {
  if (reduced || to <= from) return [to]
  const gap = to - from
  const steps = Math.min(30, gap)
  const frames: number[] = []
  for (let i = 1; i <= steps; i++) {
    const t = 1 - Math.pow(1 - i / steps, 3) // easeOutCubic
    // Leave room for one +1 per remaining step so frames stay strictly increasing.
    frames.push(Math.min(to - (steps - i), Math.max(from + i, Math.round(from + gap * t))))
  }
  return frames
}

/** Photosensitivity guard: no more than 3 flashes inside any 1-second window. */
export function flashScheduleOk(timestampsMs: number[]): boolean {
  const t = [...timestampsMs].sort((a, b) => a - b)
  for (let i = 3; i < t.length; i++) if (t[i] - t[i - 3] < 1000) return false
  return true
}

interface DocLike {
  createElement(tag: string): { getContext(kind: string): unknown }
}

export function hasWebGL(doc: DocLike): boolean {
  try {
    const c = doc.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}
