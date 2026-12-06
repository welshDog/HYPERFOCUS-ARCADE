import { useEffect, useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { CanvasTexture, Color, SRGBColorSpace, type Group, type MeshBasicMaterial } from 'three'
import type { Cabinet } from '../cabinets'
import { ARC_RADIUS, arcAngle } from './logic'
import { PAINTERS, SCREEN_H, SCREEN_W } from './screens'
import { marqueeTexture } from './canvasTex'

/** Cabinet-local height and depth of the screen centre (the swoop aims here). */
export const SCREEN_Y = 1.42
export const SCREEN_Z = 0.44
const SWOOP_MS = 700
const FLASH_MS = 250

/** World transform of cabinet i on the arc: position, and the yaw that faces the pivot. */
export function cabinetPlacement(i: number): { x: number; z: number; yaw: number } {
  const a = arcAngle(i)
  return { x: Math.sin(a) * ARC_RADIUS, z: -Math.cos(a) * ARC_RADIUS, yaw: -a }
}

export function Cabinet3D(props: {
  cab: Cabinet; index: number; focused: boolean; launching: boolean; highContrast: boolean
  onTap(index: number): void
}) {
  const { cab, index, focused, launching, highContrast } = props
  const { x, z, yaw } = cabinetPlacement(index)
  const screenMat = useRef<MeshBasicMaterial>(null)
  const group = useRef<Group>(null)
  const last = useRef(-1e9)
  const launchStart = useRef<number | null>(null)

  const [screenCanvas, screenTex] = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = SCREEN_W
    c.height = SCREEN_H
    const t = new CanvasTexture(c)
    t.colorSpace = SRGBColorSpace
    return [c, t] as const
  }, [])
  const marquee = useMemo(() => marqueeTexture(cab.title, cab.hue), [cab.title, cab.hue])
  useEffect(() => () => { screenTex.dispose(); marquee.dispose() }, [screenTex, marquee])

  const trim = useMemo(() => new Color().setHSL(cab.hue / 360, 1, 0.5).multiplyScalar(highContrast ? 2.4 : 1.5), [cab.hue, highContrast])
  const glow = useMemo(() => new Color().setHSL(cab.hue / 360, 1, 0.55), [cab.hue])

  useEffect(() => { if (!launching) launchStart.current = null }, [launching])

  useFrame(({ clock }) => {
    const now = clock.elapsedTime * 1000
    // The cabinet you're facing animates at 30 fps, the others at 15 fps.
    if (now - last.current >= (focused ? 1000 / 30 : 1000 / 15)) {
      last.current = now
      PAINTERS[cab.id](screenCanvas.getContext('2d')!, now, cab.hue)
      screenTex.needsUpdate = true
    }
    // The only flash: this screen brightens in the last 250 ms of the swoop.
    let boost = 1
    if (launching && focused) {
      launchStart.current ??= now
      const t = now - launchStart.current
      boost = 1 + 2.5 * Math.min(1, Math.max(0, (t - (SWOOP_MS - FLASH_MS)) / FLASH_MS))
    }
    screenMat.current?.color.setScalar(1.25 * boost)
  })

  const tap = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    props.onTap(index)
  }

  const body = '#140c22'
  return (
    <group ref={group} position={[x, 0, z]} rotation={[0, yaw, 0]} onClick={tap}>
      {/* body */}
      <mesh position={[0, 1.05, 0]}>
        <boxGeometry args={[1.1, 2.1, 0.8]} />
        <meshStandardMaterial color={body} roughness={0.55} metalness={0.35} />
      </mesh>
      {/* side trims */}
      {[-0.56, 0.56].map((sx) => (
        <mesh key={sx} position={[sx, 1.05, 0.41]}>
          <boxGeometry args={[0.03, 2.1, 0.03]} />
          <meshBasicMaterial color={trim} toneMapped={false} />
        </mesh>
      ))}
      {/* marquee */}
      <mesh position={[0, 2.02, 0.42]} rotation={[-0.18, 0, 0]}>
        <planeGeometry args={[1.0, 0.25]} />
        <meshBasicMaterial map={marquee} toneMapped={false} color={new Color(1.25, 1.25, 1.25)} />
      </mesh>
      <mesh position={[0, 1.86, 0.42]}>
        <boxGeometry args={[1.1, 0.03, 0.03]} />
        <meshBasicMaterial color={trim} toneMapped={false} />
      </mesh>
      {/* screen, recessed in a bezel */}
      <mesh position={[0, SCREEN_Y, SCREEN_Z]}>
        <boxGeometry args={[0.92, 0.78, 0.04]} />
        <meshStandardMaterial color="#05030a" roughness={0.3} />
      </mesh>
      <mesh position={[0, SCREEN_Y, SCREEN_Z + 0.025]}>
        <planeGeometry args={[0.8, 0.65]} />
        <meshBasicMaterial ref={screenMat} map={screenTex} toneMapped={false} />
      </mesh>
      {/* control deck */}
      <mesh position={[0, 0.9, 0.5]} rotation={[0.5, 0, 0]}>
        <boxGeometry args={[1.1, 0.06, 0.34]} />
        <meshStandardMaterial color="#1d1230" roughness={0.5} metalness={0.4} />
      </mesh>
      <mesh position={[-0.28, 0.98, 0.5]}>
        <cylinderGeometry args={[0.018, 0.018, 0.14, 8]} />
        <meshStandardMaterial color="#222" />
      </mesh>
      <mesh position={[-0.28, 1.06, 0.5]}>
        <sphereGeometry args={[0.05, 16, 12]} />
        <meshStandardMaterial color={glow} emissive={glow} emissiveIntensity={0.6} />
      </mesh>
      {[0.12, 0.3].map((bx, i) => (
        <mesh key={bx} position={[bx, 0.96, 0.52]} rotation={[0.5, 0, 0]}>
          <cylinderGeometry args={[0.045, 0.045, 0.03, 16]} />
          <meshStandardMaterial color={i ? '#ffd23f' : glow} emissive={i ? '#ffb000' : glow} emissiveIntensity={0.8} />
        </mesh>
      ))}
      {/* kick plate glow */}
      <mesh position={[0, 0.06, 0.41]}>
        <boxGeometry args={[1.1, 0.03, 0.03]} />
        <meshBasicMaterial color={trim} toneMapped={false} />
      </mesh>
      <pointLight position={[0, 1.9, 1.4]} color={glow} intensity={focused ? 9 : 5} distance={5} decay={2} />
    </group>
  )
}
