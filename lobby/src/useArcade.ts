import { useCallback, useEffect, useState } from 'react'
import type { GameId } from './cabinets'

export type MotionPref = 'auto' | 'on' | 'off'
export interface Settings { reducedMotion: MotionPref; sound: boolean; highContrast: boolean }
export interface ArcadeState {
  coins: number
  pendingCoins: number
  trophies: Record<string, number>
  gifts?: Record<string, number>
  settings: Settings
  lastGame: GameId | null
}
interface Bridge {
  getState(): ArcadeState
  setSettings(p: Partial<Settings>): Settings
  takePending(): number
  prefersReducedMotion(): boolean
  claimGift?(code: string): number
  isGift?(code: string): boolean
}

declare global { interface Window { HFZArcade?: Bridge } }

const FALLBACK: ArcadeState = {
  coins: 0, pendingCoins: 0, trophies: {}, lastGame: null,
  settings: { reducedMotion: 'auto', sound: true, highContrast: false },
}

/** React view of the shared arcade wallet. Works (in memory) even if the bridge failed to load. */
export function useArcade() {
  const bridge = typeof window !== 'undefined' ? window.HFZArcade : undefined
  const [state, setState] = useState<ArcadeState>(() => bridge?.getState() ?? FALLBACK)
  const [reduced, setReduced] = useState<boolean>(() => bridge?.prefersReducedMotion() ?? false)

  const refresh = useCallback(() => {
    if (!bridge) return
    setState(bridge.getState())
    setReduced(bridge.prefersReducedMotion())
  }, [bridge])

  useEffect(() => {
    // Another tab (or a game in this tab before bfcache restore) may have earned coins.
    const onStorage = (e: StorageEvent) => { if (e.key === 'hfz_arcade.v1') refresh() }
    const onShow = () => refresh()
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    window.addEventListener('storage', onStorage)
    window.addEventListener('pageshow', onShow)
    mq.addEventListener?.('change', refresh)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('pageshow', onShow)
      mq.removeEventListener?.('change', refresh)
    }
  }, [refresh])

  const setSettings = useCallback((p: Partial<Settings>) => {
    bridge?.setSettings(p)
    refresh()
  }, [bridge, refresh])

  const takePending = useCallback(() => {
    const n = bridge?.takePending() ?? 0
    refresh()
    return n
  }, [bridge, refresh])

  return { state, reduced, setSettings, takePending }
}
