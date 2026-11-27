'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree, type RootState } from '@react-three/fiber'
import { PerformanceMonitor, useGLTF } from '@react-three/drei'
import { Bloom, EffectComposer, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { ISSUES } from './content'
import { stageOf, type FixProgress } from './FixesSection'
import { holo, type Holo } from './hologram'

const AVATAR_URL = '/models/avatar.glb'
const RED = new THREE.Color(1.3, 0.24, 0.22)
const GREEN = new THREE.Color(0.3, 1.35, 0.78)
const BLUE = new THREE.Color(0.6, 1.2, 2.2)
const V = new THREE.Vector3(0.95, 0.72, 0.55) // where the vignette floats
const JOINTS = ['Head', 'Torso', 'ArmRUpper', 'ArmRFore', 'ArmLUpper', 'ArmLFore'] as const
type Joint = (typeof JOINTS)[number]
type Pose = Record<Joint, [number, number, number]>
const POSES: Record<'inspect' | 'type' | 'win', Pose> = {
  inspect: { Head: [0.12, 0.42, 0.14], Torso: [0.03, 0.12, 0], ArmRUpper: [-1.1, 0, 0.42], ArmRFore: [-1.75, 0, 0], ArmLUpper: [-0.15, 0, -0.05], ArmLFore: [-0.35, 0, 0] },
  type: { Head: [0.28, 0.28, 0], Torso: [0.1, 0.05, 0], ArmRUpper: [-0.62, 0, 0.16], ArmRFore: [-1.05, 0, 0], ArmLUpper: [-0.62, 0, -0.16], ArmLFore: [-1.05, 0, 0] },
  win: { Head: [-0.12, 0.3, 0], Torso: [-0.04, 0.1, 0], ArmRUpper: [-0.25, 0, -0.08], ArmRFore: [-0.6, 0, 0], ArmLUpper: [-0.3, 0, 2.35], ArmLFore: [-0.9, 0, 0] },
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const ease = (x: number) => { const c = clamp01(x); return c * c * (3 - 2 * c) }
const hot = (c: THREE.Color, opacity = 1) => new THREE.MeshBasicMaterial({ color: c.clone(), toneMapped: false, transparent: true, opacity })

// ---------- incident screen, drawn on a 2D canvas ----------
function makeScreen() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024; canvas.height = 620
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8
  const draw = (idx: number, stage: number) => {
    const g = canvas.getContext('2d')!
    const it = ISSUES[idx], lines = [it.bad, it.fixing, it.ok][stage]
    const col = ['#FF6B60', '#7CC7FF', '#3EE08F'][stage], status = ['BROKEN', 'FIXING', 'FIXED'][stage]
    const mono = getComputedStyle(document.body).getPropertyValue('--font-code') || 'monospace'
    g.clearRect(0, 0, canvas.width, canvas.height)
    g.fillStyle = 'rgba(8,12,20,0.86)'; g.fillRect(0, 0, canvas.width, canvas.height)
    g.fillStyle = 'rgba(255,255,255,0.05)'; for (let y = 0; y < canvas.height; y += 6) g.fillRect(0, y, canvas.width, 2)
    g.font = `500 30px ${mono}, monospace`; g.fillStyle = '#8B93A7'
    g.fillText(`incident #${String(idx + 1).padStart(2, '0')} · ${it.title.toLowerCase()}`, 48, 76)
    g.font = `600 26px ${mono}, monospace`
    const w = g.measureText(status).width + 36
    g.fillStyle = col; g.beginPath(); g.roundRect(canvas.width - 48 - w, 46, w, 44, 22); g.fill()
    g.fillStyle = '#04140C'; g.fillText(status, canvas.width - 48 - w + 18, 77)
    g.fillStyle = 'rgba(255,255,255,0.1)'; g.fillRect(48, 112, canvas.width - 96, 2)
    g.font = `400 36px ${mono}, monospace`
    lines.forEach((ln, i) => {
      g.fillStyle = ln.startsWith('✗') ? '#FF6B60' : ln.startsWith('✓') ? '#3EE08F' : ln.startsWith('+') ? '#7EE2AE' : ln.startsWith('-') ? '#FF8F86' : '#E8ECF4'
      g.fillText(ln, 48, 196 + i * 92)
    })
    g.strokeStyle = col; g.lineWidth = 4; g.globalAlpha = 0.8; g.strokeRect(2, 2, canvas.width - 4, canvas.height - 4); g.globalAlpha = 1
    tex.needsUpdate = true
  }
  return { tex, draw }
}

// ---------- the five issue vignettes ----------
type Vignette = { grp: THREE.Group; update: (t: number, k: number, f: number) => void }

function makeVignettes(): Vignette[] {
  const out: Vignette[] = []
  { // double charge: two payments merge into one, wrapped in an idempotency key
    const grp = new THREE.Group()
    const cap = new THREE.CapsuleGeometry(0.07, 0.2, 8, 16)
    const a = new THREE.Mesh(cap, hot(RED)), b = new THREE.Mesh(cap, hot(RED))
    a.rotation.z = b.rotation.z = Math.PI / 2
    const key = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.012, 8, 96), hot(GREEN))
    grp.add(a, b, key)
    out.push({ grp, update(t, k) {
      const j = (1 - k) * 0.03
      a.position.set(-0.17 * (1 - k) + Math.sin(t * 23) * j, Math.sin(t * 2) * 0.03, 0)
      b.position.set(0.17 * (1 - k) + Math.cos(t * 19) * j, -Math.sin(t * 2) * 0.03, 0)
      b.scale.setScalar(Math.max(0.001, 1 - k)); a.rotation.x = t * 1.5
      ;(a.material as THREE.MeshBasicMaterial).color.lerpColors(RED, GREEN, k)
      key.scale.setScalar(Math.max(0.001, k)); key.rotation.set(Math.PI / 2 - 0.5 + Math.sin(t) * 0.15, 0, t * 0.8)
    } })
  }
  { // silent job: a dark job gets a retry ring and a notification bell
    const grp = new THREE.Group()
    const job = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.26, 0.26, 4, 0.04), hot(RED))
    const retry = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.01, 8, 96, Math.PI * 1.6), hot(BLUE))
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.06, 24, 24), hot(GREEN)); bell.position.set(0.3, 0.18, 0)
    grp.add(job, retry, bell)
    out.push({ grp, update(t, k, f) {
      ;(job.material as THREE.MeshBasicMaterial).color.lerpColors(RED, GREEN, k).multiplyScalar(k > 0.01 ? 1 : Math.sin(t * 30) > 0.6 ? 0.25 : 0.7)
      job.rotation.set(t * 0.4, t * 0.6, 0)
      retry.scale.setScalar(Math.max(0.001, ease((f - 0.42) / 0.2))); retry.rotation.z = -t * 4
      ;(retry.material as THREE.MeshBasicMaterial).opacity = 1 - k * 0.6
      bell.scale.setScalar(Math.max(0.001, k) * (1 + Math.sin(t * 8) * 0.08 * k))
    } })
  }
  { // AI drift: a wandering agent gets pulled into a clean loop through a gate
    const grp = new THREE.Group()
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 24, 24), hot(BLUE))
    const gate = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.008, 8, 96), hot(GREEN)); gate.position.set(0.2, 0, 0); gate.rotation.y = Math.PI / 2
    const TR = 40, tg = new THREE.BufferGeometry()
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TR * 3), 3))
    const trail = new THREE.Line(tg, new THREE.LineBasicMaterial({ color: BLUE.clone().multiplyScalar(0.6), toneMapped: false, transparent: true, opacity: 0.8 }))
    grp.add(orb, gate, trail)
    const drift = new THREE.Vector3(), loop = new THREE.Vector3()
    out.push({ grp, update(t, k) {
      const R = 0.12 + (Math.sin(t * 0.37) + 1) * 0.14
      drift.set(Math.cos(t * 2.3) * R + Math.sin(t * 5.1) * 0.05, Math.sin(t * 1.7) * 0.22, Math.sin(t * 2.9) * R)
      loop.set(Math.cos(t * 2.5) * 0.2, 0, Math.sin(t * 2.5) * 0.2)
      orb.position.lerpVectors(drift, loop, k)
      ;(orb.material as THREE.MeshBasicMaterial).color.lerpColors(BLUE, GREEN, k * 0.6)
      gate.scale.setScalar(Math.max(0.001, k))
      const tp = tg.attributes.position.array as Float32Array
      tp.copyWithin(3, 0, (TR - 1) * 3); tp[0] = orb.position.x; tp[1] = orb.position.y; tp[2] = orb.position.z
      tg.attributes.position.needsUpdate = true
    } })
  }
  { // migration: a broken database stack realigns, with a rehearsal copy beside it
    const grp = new THREE.Group()
    const disk = new THREE.CylinderGeometry(0.15, 0.15, 0.07, 48)
    const disks = [0, 1, 2].map((i) => { const m = new THREE.Mesh(disk, hot(RED)); m.position.y = i * 0.1 - 0.12; grp.add(m); return m })
    const ghost = new THREE.Group(); ghost.position.x = 0.32
    ;[0, 1, 2].forEach((i) => {
      const m = new THREE.LineSegments(new THREE.EdgesGeometry(disk), new THREE.LineBasicMaterial({ color: GREEN, toneMapped: false }))
      m.position.y = i * 0.1 - 0.12; ghost.add(m)
    })
    grp.add(ghost)
    out.push({ grp, update(t, k, f) {
      disks.forEach((d, i) => {
        ;(d.material as THREE.MeshBasicMaterial).color.lerpColors(RED, GREEN, k).multiplyScalar(k > 0.01 ? 1 : Math.sin(t * 14 + i) > 0 ? 1 : 0.35)
        d.position.x = i === 2 ? 0.08 * (1 - k) : 0; d.rotation.z = i === 2 ? 0.35 * (1 - k) : 0
      })
      ghost.scale.setScalar(Math.max(0.001, ease((f - 0.42) / 0.25)))
      grp.rotation.y = t * 0.3
    } })
  }
  { // flaky tests: blinking dots lock green one by one
    const grp = new THREE.Group()
    const dot = new THREE.SphereGeometry(0.035, 16, 16)
    const cells: THREE.Mesh[] = []
    for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) {
      const m = new THREE.Mesh(dot, hot(GREEN)); m.position.set((c - 2) * 0.11, (1 - r) * 0.11, 0); grp.add(m); cells.push(m)
    }
    out.push({ grp, update(t, k) {
      cells.forEach((m, i) => {
        const locked = i < Math.floor(k * cells.length + 0.001)
        const flake = Math.sin(t * (3 + i * 0.7) + i * 2.1) > 0.35
        ;(m.material as THREE.MeshBasicMaterial).color.copy(locked || !flake ? GREEN : RED)
        m.scale.setScalar(locked ? 1 : 0.85 + Math.sin(t * 6 + i) * 0.1)
      })
      grp.rotation.y = Math.sin(t * 0.6) * 0.4
    } })
  }
  out.forEach((v) => { v.grp.visible = false; v.grp.position.copy(V) })
  return out
}

function buildFixes() {
  const screen = makeScreen()
  return {
    screen,
    vignettes: makeVignettes(),
    ringMat: hot(GREEN), discMat: hot(GREEN, 0.5),
    keyboardMat: new THREE.MeshBasicMaterial({ color: BLUE.clone().multiplyScalar(0.35), toneMapped: false, transparent: true, opacity: 0, side: THREE.DoubleSide }),
    keyboardEdgeMat: new THREE.LineBasicMaterial({ color: BLUE, toneMapped: false, transparent: true, opacity: 0 }),
    keyboardEdges: new THREE.EdgesGeometry(new THREE.PlaneGeometry(0.62, 0.22)),
    sparkGeo: new THREE.SphereGeometry(0.012, 8, 8),
    grid: new THREE.GridHelper(12, 24, 0x1d2a3a, 0x121a26),
    screenGeo: new RoundedBoxGeometry(1.56, 1.0, 0.04, 4, 0.02),
  }
}
type Fixes = ReturnType<typeof buildFixes>

type Live = { shownIdx: number; shownStage: number; swap: number; sparks: Array<{ m: THREE.Mesh; t: number; from: THREE.Vector3; to: THREE.Vector3 }> }
type Ctx = {
  g: Fixes; st: Live; progress: React.RefObject<FixProgress>; reduce: boolean
  world: React.RefObject<THREE.Group | null>; avatar: React.RefObject<THREE.Group | null>; keyboard: React.RefObject<THREE.Group | null>
  hologram: React.RefObject<{ main: Holo; vignettes: Holo[] } | null>
  screenGroup: React.RefObject<THREE.Group | null>; joints: Partial<Record<Joint, THREE.Object3D>>; rest: Partial<Record<Joint, THREE.Euler>>
}
const kbWorld = new THREE.Vector3()

// One frame of the section. Outside the component because it mutates three.js objects every frame.
function stepFixes({ g, st, progress, reduce, world, avatar, keyboard, screenGroup, joints, rest, hologram }: Ctx, state: RootState, delta: number) {
  const w = world.current, av = avatar.current, kb = keyboard.current, scr = screenGroup.current
  if (!w || !av || !kb || !scr) return
  const dt = Math.min(delta, 0.05), t = state.clock.elapsedTime
  const { idx, f } = progress.current
  const stage = stageOf(f)
  if (idx !== st.shownIdx || stage !== st.shownStage) g.screen.draw(idx, stage)
  if (idx !== st.shownIdx) { st.swap = 0; g.vignettes.forEach((v, i) => { v.grp.visible = i === idx }) }
  st.shownIdx = idx; st.shownStage = stage
  const k = ease((f - 0.45) / 0.3) // how fixed the current issue is

  // framing: avatar and screen on the right on wide screens, centred above the panel on phones
  const aspect = state.size.width / state.size.height
  const wide = state.size.width > 820
  if (wide) {
    w.position.set(Math.min(1.6, aspect * 0.95), 0, 0)
    state.camera.position.set(0.6, 1.6, 7.2)
    state.camera.lookAt(0.15 + w.position.x * 0.35, 1.05, 0)
  } else {
    // portrait: back off until the ~3.4-unit-wide scene fits, and aim low so it sits above the panel
    w.position.set(0, 0, 0)
    const z = Math.min(16, Math.max(8.6, 3.4 / (0.536 * aspect)))
    state.camera.position.set(0.35, 1.9, z)
    state.camera.lookAt(0.35, -0.2, 0)
  }

  // materialise as the section scrolls in, dematerialise as it leaves; each issue's vignette does the same
  const h = hologram.current
  if (h) {
    const top = state.gl.domElement.getBoundingClientRect().top / innerHeight
    const on = ease((1 - top) / 0.8) * (1 - ease(-top / 0.7))
    const H = state.size.height, pr = state.viewport.dpr
    h.main.update(t, on, H, pr)
    const vk = reduce ? 1 : ease(f / 0.12) * (idx === ISSUES.length - 1 ? 1 : ease((1 - f) / 0.12))
    h.vignettes[idx].update(t, on * vk, H, pr)
  }

  st.swap = Math.min(1, st.swap + dt * 3)
  const v = g.vignettes[idx]
  v.update(t, k, f)
  v.grp.scale.setScalar(Math.max(0.001, ease(st.swap)))
  v.grp.position.y = V.y + Math.sin(t * 1.4) * 0.03
  g.ringMat.color.lerpColors(RED, GREEN, k)
  g.discMat.color.lerpColors(RED, GREEN, k)

  // pose: inspect while broken, type while fixing, celebrate when fixed
  const wType = ease((f - 0.38) / 0.08) * (1 - ease((f - 0.74) / 0.06))
  const wWin = ease((f - 0.74) / 0.06)
  const wInspect = Math.max(0, 1 - wType - wWin)
  const smooth = 1 - Math.exp(-dt * 10)
  for (const j of JOINTS) {
    const p = joints[j], r = rest[j]
    if (!p || !r) continue
    const a = POSES.inspect[j], b = POSES.type[j], c = POSES.win[j]
    let x = a[0] * wInspect + b[0] * wType + c[0] * wWin
    let y = a[1] * wInspect + b[1] * wType + c[1] * wWin
    let z = a[2] * wInspect + b[2] * wType + c[2] * wWin
    if (j === 'ArmLFore') x += Math.sin(t * 22) * 0.12 * wType
    if (j === 'ArmRFore') x += Math.sin(t * 22 + 1.7) * 0.12 * wType
    if (j === 'Head') { x += Math.sin(t * 9) * 0.1 * wWin + Math.sin(t * 1.3) * 0.03; y += Math.sin(t * 0.7) * 0.05 * wInspect }
    if (j === 'ArmLUpper') z += Math.sin(t * 9) * 0.12 * wWin
    p.rotation.x += (r.x + x - p.rotation.x) * smooth
    p.rotation.y += (r.y + y - p.rotation.y) * smooth
    p.rotation.z += (r.z + z - p.rotation.z) * smooth
  }
  av.position.y = Math.abs(Math.sin(t * 9)) * 0.035 * wWin + Math.sin(t * 2) * 0.004
  g.keyboardMat.opacity = wType * 0.55
  g.keyboardEdgeMat.opacity = wType
  kb.visible = wType > 0.01

  // sparks fly from the keyboard to the screen while fixing
  if (wType > 0.5 && !reduce && Math.random() < 0.5) {
    const m = new THREE.Mesh(g.sparkGeo, hot(GREEN))
    w.worldToLocal(kb.getWorldPosition(kbWorld))
    m.position.copy(kbWorld); m.position.x += (Math.random() - 0.5) * 0.3
    w.add(m)
    st.sparks.push({ m, t: 0, from: m.position.clone(), to: scr.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.0, (Math.random() - 0.5) * 0.6, 0.05)) })
  }
  for (let i = st.sparks.length - 1; i >= 0; i--) {
    const s = st.sparks[i]; s.t += dt * 1.6
    s.m.position.lerpVectors(s.from, s.to, ease(s.t)); s.m.position.y += Math.sin(s.t * Math.PI) * 0.25
    if (s.t >= 1) { w.remove(s.m); (s.m.material as THREE.Material).dispose(); st.sparks.splice(i, 1) }
  }
}

function Environment() {
  const gl = useThree((st) => st.gl)
  const env = useMemo(() => new THREE.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture, [gl])
  useEffect(() => () => env.dispose(), [env])
  return <primitive object={env} attach="environment" />
}

function Stage({ progress, reduce }: { progress: React.RefObject<FixProgress>; reduce: boolean }) {
  const { scene: model, nodes } = useGLTF(AVATAR_URL)
  const g = useMemo(() => buildFixes(), [])
  const world = useRef<THREE.Group>(null)
  const avatar = useRef<THREE.Group>(null)
  const keyboard = useRef<THREE.Group>(null)
  const screenGroup = useRef<THREE.Group>(null)
  const st = useRef<Live>({ shownIdx: -1, shownStage: -1, swap: 1, sparks: [] })
  const hologram = useRef<{ main: Holo; vignettes: Holo[] } | null>(null)
  const joints = useMemo(() => Object.fromEntries(JOINTS.map((j) => [j, nodes[j]])) as Partial<Record<Joint, THREE.Object3D>>, [nodes])
  const rest = useMemo(() => Object.fromEntries(JOINTS.map((j) => [j, nodes[j]?.rotation.clone()])) as Partial<Record<Joint, THREE.Euler>>, [nodes])

  useEffect(() => {
    model.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined
      if (!m) return
      m.envMapIntensity = 0.6
      if (m.name === 'Shoe') m.color.setScalar(0.45) // white shoes were bright enough to glow
    })
  }, [model])

  // the avatar, props and vignettes render as hologram particles; the incident screen stays solid so it reads
  useEffect(() => {
    if (!world.current) return
    const vignettes = g.vignettes.map((v) => holo(v.grp, { density: 3000, size: 16 }))
    const main = holo(world.current, {
      density: 1000, size: 13, tintK: 0.55,
      skip: (m) => { const mat = m.material as THREE.MeshPhysicalMaterial; return !!mat.map || mat.transmission > 0 },
    })
    hologram.current = { main, vignettes }
    return () => { main.dispose(); vignettes.forEach((v) => v.dispose()); hologram.current = null }
  }, [g, model])

  useFrame((state, delta) => stepFixes({ g, st: st.current, progress, reduce, world, avatar, keyboard, screenGroup, joints, rest, hologram }, state, delta))

  return (
    <>
      <hemisphereLight args={[0xaab8ff, 0x0b0f18, 0.7]} />
      <directionalLight color={0xffe2c8} intensity={2.4} position={[2.5, 3.5, 4]} />
      <directionalLight color={0x3ee08f} intensity={3.2} position={[-3, 2.5, -2.5]} />
      <group ref={world}>
        <primitive object={g.grid} />
        <mesh material={g.discMat} rotation={[-Math.PI / 2, 0, 0]} position={[-0.55, 0.005, 0]}>
          <ringGeometry args={[0.55, 0.6, 96]} />
        </mesh>
        <group ref={screenGroup} position={[0.82, 1.42, 0.1]} rotation={[0, -0.42, 0]}>
          <mesh geometry={g.screenGeo}>
            <meshPhysicalMaterial color={0xffffff} roughness={0.1} transmission={1} thickness={0.2} transparent opacity={0.35} />
          </mesh>
          <mesh position={[0, 0, 0.025]}>
            <planeGeometry args={[1.48, 0.9]} />
            <meshBasicMaterial map={g.screen.tex} transparent toneMapped={false} />
          </mesh>
        </group>
        <mesh position={[0.95, 0.32, 0.55]}>
          <cylinderGeometry args={[0.42, 0.46, 0.06, 64]} />
          <meshStandardMaterial color={0x0d1320} roughness={0.4} metalness={0.6} />
        </mesh>
        <mesh material={g.ringMat} rotation={[Math.PI / 2, 0, 0]} position={[0.95, 0.355, 0.55]}>
          <torusGeometry args={[0.44, 0.008, 8, 96]} />
        </mesh>
        {g.vignettes.map((v, i) => <primitive key={i} object={v.grp} />)}
        <group ref={avatar} position={[-0.55, 0, 0]} rotation={[0, 0.62, 0]}>
          <primitive object={model} />
          <group ref={keyboard} position={[0, 0.86, 0.48]} rotation={[-Math.PI / 2 + 0.25, 0, 0]}>
            <mesh material={g.keyboardMat}><planeGeometry args={[0.62, 0.22]} /></mesh>
            <lineSegments geometry={g.keyboardEdges} material={g.keyboardEdgeMat} />
          </group>
        </group>
      </group>
    </>
  )
}

export default function FixesScene({ progress }: { progress: React.RefObject<FixProgress> }) {
  const wrap = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  const [dpr, setDpr] = useState(2)
  const [reduce] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting))
    if (wrap.current) io.observe(wrap.current)
    return () => io.disconnect()
  }, [])

  return (
    <div ref={wrap} style={{ position: 'absolute', inset: 0 }}>
      <Canvas
        dpr={[1, dpr]}
        frameloop={visible ? 'always' : 'never'}
        camera={{ fov: 30, near: 0.1, far: 50, position: [0.6, 1.6, 7.2] }}
        gl={{ antialias: false, alpha: true }}
      >
        <PerformanceMonitor onDecline={() => setDpr(1)} />
        <Environment />
        <Stage progress={progress} reduce={reduce} />
        <EffectComposer multisampling={4}>
          <Bloom mipmapBlur luminanceThreshold={1} intensity={0.7} radius={0.5} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      </Canvas>
    </div>
  )
}

useGLTF.preload(AVATAR_URL)
