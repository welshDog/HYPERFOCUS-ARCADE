export type GameId = 'vault' | 'brain' | 'superpower'

export interface Cabinet {
  id: GameId
  title: string
  emoji: string
  tagline: string
  href: string
  hue: number
  needsWebGL: boolean
  /** One-line "how it feels" shown on the cabinet's coin slot. */
  hook: string
}

export const CABINETS: Cabinet[] = [
  {
    id: 'vault',
    title: 'MIND VAULT',
    emoji: '🧠',
    tagline: 'Crack glowing 3D puzzle boxes. No reading, just your eyes.',
    href: '/vault/',
    hue: 275,
    needsWebGL: true,
    hook: '5 worlds · 10 puzzle types',
  },
  {
    id: 'brain',
    title: 'BRAIN ARCADE',
    emoji: '🕹️',
    tagline: 'Fast focus games that read your energy and keep up with you.',
    href: '/brain/',
    hue: 190,
    needsWebGL: false,
    hook: 'pick your energy · go',
  },
  {
    id: 'superpower',
    title: 'SUPERPOWER',
    emoji: '⚡',
    tagline: 'Five neon skill chambers, then the boss vault door. Can you crack it?',
    href: '/superpower/',
    hue: 320,
    needsWebGL: false,
    hook: '5 chambers · 1 boss door',
  },
]

export const GAME_NAMES: Record<GameId, string> = {
  vault: 'MIND VAULT',
  brain: 'BRAIN ARCADE',
  superpower: 'SUPERPOWER',
}
