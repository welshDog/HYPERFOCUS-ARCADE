import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { MeshReflectorMaterial } from '@react-three/drei'
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, type Points } from 'three'
import { CABINETS } from '../cabinets'
import { gridTexture, signTexture } from './canvasTex'

function Floor({ reflector }: { reflector: boolean }) {
  const grid = useMemo(() => gridTexture(), [])
  useEffect(() => () => grid.dispose(), [grid])
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -1]}>
      <planeGeometry args={[30, 30]} />
      {reflector ? (
        <MeshReflectorMaterial
          resolution={512} blur={[300, 80]} mixBlur={0.8} mixStrength={6} mirror={0.6}
          roughness={0.9} depthScale={0.6} minDepthThreshold={0.4} maxDepthThreshold={1.2}
          color="#0a0614" metalness={0.5} emissiveMap={grid} emissive="#ffffff" emissiveIntensity={0.35}
        />
      ) : (
        <meshStandardMaterial color="#0a0614" roughness={0.8} emissiveMap={grid} emissive="#ffffff" emissiveIntensity={0.5} />
      )}
    </mesh>
  )
}

function Sign() {
  const aspect = useThree((s) => s.size.width / s.size.height)
  const t = useMemo(() => signTexture(), [])
  useEffect(() => () => t.dispose(), [t])
  return (
    <group position={[0, 3.3, -5.2]} scale={aspect < 0.8 ? 0.7 : 1}>
      <mesh>
        <planeGeometry args={[4.4, 1.1]} />
        <meshBasicMaterial map={t} transparent toneMapped={false} color={new Color(1.5, 1.5, 1.5)} />
      </mesh>
    </group>
  )
}

function Dust({ count }: { count: number }) {
  const ref = useRef<Points>(null)
  const geo = useMemo(() => {
    const g = new BufferGeometry()
    const pos = new Float32Array(count * 3)
    const col = new Float32Array(count * 3)
    const c = new Color()
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 10
      pos[i * 3 + 1] = Math.random() * 4
      pos[i * 3 + 2] = -Math.random() * 6 + 1
      c.setHSL(CABINETS[i % CABINETS.length].hue / 360, 1, 0.65)
      col.set([c.r, c.g, c.b], i * 3)
    }
    g.setAttribute('position', new BufferAttribute(pos, 3))
    g.setAttribute('color', new BufferAttribute(col, 3))
    return g
  }, [count])
  useEffect(() => () => geo.dispose(), [geo])
  useFrame((_, dt) => {
    const p = geo.getAttribute('position') as BufferAttribute
    const a = p.array as Float32Array
    for (let i = 1; i < a.length; i += 3) a[i] = a[i] > 4 ? 0 : a[i] + dt * 0.12 // slow drift up
    p.needsUpdate = true
  })
  return (
    <points ref={ref} geometry={geo}>
      <pointsMaterial size={0.035} vertexColors transparent opacity={0.8} blending={AdditiveBlending} depthWrite={false} />
    </points>
  )
}

export function Stage(props: { reflector: boolean; dust: number }) {
  return (
    <>
      <color attach="background" args={['#05020a']} />
      <fog attach="fog" args={['#05020a', 6, 15]} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[2, 5, 3]} intensity={0.5} color="#b9a6ff" />
      <Floor reflector={props.reflector} />
      <mesh position={[0, 3, -5.4]}>
        <planeGeometry args={[30, 8]} />
        <meshStandardMaterial color="#07040e" roughness={1} />
      </mesh>
      <Sign />
      {props.dust > 0 && <Dust count={props.dust} />}
    </>
  )
}
