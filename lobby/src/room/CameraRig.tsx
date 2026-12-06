import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { arcAngle, easeInOutCubic } from './logic'
import { cabinetPlacement, SCREEN_Y, SCREEN_Z } from './Cabinet3D'

const SWOOP_MS = 700
const FOV = 50
const SWOOP_FOV = 38
const RAIL = new Vector3(0, 1.75, 2.4) // behind the pivot: the focused cabinet sits ~5.4 units away
const LOOK = new Vector3(0, 1.05, -3)
const UP = new Vector3(0, 1, 0)

function screenPoint(i: number, out: Vector3, ahead: number): Vector3 {
  const { x, z, yaw } = cabinetPlacement(i)
  // Cabinet-local +z points at the pivot; rotate it by the cabinet's yaw.
  const dx = Math.sin(yaw), dz = Math.cos(yaw)
  const d = SCREEN_Z + ahead
  return out.set(x + dx * d, SCREEN_Y, z + dz * d)
}

export function CameraRig({ focus, launching }: { focus: number; launching: boolean }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const yaw = useRef(-arcAngle(focus))
  const yawVel = useRef(0)
  const start = useRef<number | null>(null)
  const v = useRef({ railPos: new Vector3(), railLook: new Vector3(), endPos: new Vector3(), endLook: new Vector3(), pos: new Vector3(), look: new Vector3() })

  // Back from a game (bfcache) or launch cancelled: return to the rail.
  useEffect(() => { if (!launching) start.current = null }, [launching])

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    const target = -arcAngle(focus) + Math.sin((t * Math.PI * 2) / 8) * MathUtils.degToRad(0.6)
    // Critically damped spring, settles in ~450 ms.
    // Fixed 1/120 s substeps: stable and the same speed at any frame rate (slow phones included).
    const w = 12
    for (let left = Math.min(dt, 0.5); left > 0; left -= 1 / 120) {
      const step = Math.min(left, 1 / 120)
      const acc = w * w * (target - yaw.current) - 2 * w * yawVel.current
      yawVel.current += acc * step
      yaw.current += yawVel.current * step
    }

    const s = v.current
    s.railPos.copy(RAIL).applyAxisAngle(UP, yaw.current)
    s.railLook.copy(LOOK).applyAxisAngle(UP, yaw.current)

    let k = 0
    if (launching) {
      start.current ??= t
      k = easeInOutCubic(Math.min(1, ((t - start.current) * 1000) / SWOOP_MS))
    }
    if (k > 0) {
      screenPoint(focus, s.endPos, 0.35)
      screenPoint(focus, s.endLook, 0)
      s.pos.lerpVectors(s.railPos, s.endPos, k)
      s.look.lerpVectors(s.railLook, s.endLook, k)
    } else {
      s.pos.copy(s.railPos)
      s.look.copy(s.railLook)
    }
    camera.position.copy(s.pos)
    camera.lookAt(s.look)
    const fov = MathUtils.lerp(FOV, SWOOP_FOV, k)
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix() }
  })
  return null
}
