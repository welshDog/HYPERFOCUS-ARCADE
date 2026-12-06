// Pure rules for the 3D room: no DOM, no three.js, so node --test can cover them.

export type Tier = 'high' | 'medium' | 'low';
export type RoomPref = 'auto' | 'off';

const ORDER: Tier[] = ['low', 'medium', 'high'];

export const TIER_SPEC: Record<Tier, { reflector: boolean; bloom: boolean; dust: number; dpr: number }> = {
  high: { reflector: true, bloom: true, dust: 300, dpr: 2 },
  medium: { reflector: false, bloom: true, dust: 150, dpr: 1.5 },
  low: { reflector: false, bloom: false, dust: 0, dpr: 1 },
};

export function startTier(fine: boolean, width: number): Tier {
  return fine && width > 900 ? 'high' : 'medium';
}

/** One step per performance event. Declining from low means the phone can't cope: give up to 2D. */
export function nextTier(cur: Tier, ev: 'decline' | 'incline', start: Tier): Tier | 'giveup' {
  const i = ORDER.indexOf(cur);
  if (ev === 'decline') return i === 0 ? 'giveup' : ORDER[i - 1];
  return ORDER[Math.min(i + 1, ORDER.indexOf(start))];
}

export const SWIPE_PX = 40;
export const FLING_PX_PER_MS = 0.35;

/** Dragging left (negative dx) moves to the next cabinet on the right. */
export function focusFromSwipe(dx: number, vx: number, cur: number, count: number): number {
  let dir = 0;
  if (Math.abs(dx) > SWIPE_PX) dir = dx < 0 ? 1 : -1;
  else if (Math.abs(vx) > FLING_PX_PER_MS) dir = vx < 0 ? 1 : -1;
  return Math.max(0, Math.min(count - 1, cur + dir));
}

export function isTap(dx: number, dy: number, ms: number): boolean {
  return Math.abs(dx) < 10 && Math.abs(dy) < 10 && ms < 300;
}

export function shouldLoadRoom(o: { webgl: boolean; reduced: boolean; saveData: boolean; pref: RoomPref; gaveUp: boolean }): boolean {
  return o.webgl && !o.reduced && !o.saveData && o.pref !== 'off' && !o.gaveUp;
}

const PREF_KEY = 'hfz_lobby.v1';

export function readLobbyPref(storage: Pick<Storage, 'getItem'> | null): RoomPref {
  try {
    const raw = storage?.getItem(PREF_KEY);
    return raw && JSON.parse(raw)?.room === 'off' ? 'off' : 'auto';
  } catch {
    return 'auto';
  }
}

export function writeLobbyPref(storage: Pick<Storage, 'setItem'> | null, v: RoomPref): void {
  try {
    storage?.setItem(PREF_KEY, JSON.stringify({ room: v }));
  } catch {
    /* private mode or full storage: the choice just won't stick */
  }
}

const ANGLES_DEG = [-32, 0, 32];
export const ARC_RADIUS = 3;

export function arcAngle(i: number): number {
  return (ANGLES_DEG[i] * Math.PI) / 180;
}

export function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
