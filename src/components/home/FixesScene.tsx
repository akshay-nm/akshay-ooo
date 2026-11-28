'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree, type RootState } from '@react-three/fiber'
import { PerformanceMonitor } from '@react-three/drei'
import { Bloom, EffectComposer, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { ISSUES } from './content'
import { stageOf, type FixProgress } from './FixesSection'
import { holo, type Holo } from './hologram'

const RED = new THREE.Color(1.3, 0.24, 0.22)
const GREEN = new THREE.Color(0.3, 1.35, 0.78)
const BLUE = new THREE.Color(0.6, 1.2, 2.2)
const V = new THREE.Vector3(0.7, 0.62, 0.8) // where the illustration floats: in front of the screen, clear of the copy
const V_SCALE = 1.9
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
    discMat: hot(GREEN, 0.5),
    grid: new THREE.GridHelper(12, 24, 0x1d2a3a, 0x121a26),
    screenGeo: new RoundedBoxGeometry(1.56, 1.0, 0.04, 4, 0.02),
  }
}
type Fixes = ReturnType<typeof buildFixes>

// on: the section's presence; shown: each issue's illustration's presence (old and new crossfade)
type Live = { shownIdx: number; shownStage: number; on: number; shown: number[] }
type Ctx = {
  g: Fixes; st: Live; progress: React.RefObject<FixProgress>; reduce: boolean
  world: React.RefObject<THREE.Group | null>
  hologram: React.RefObject<{ main: Holo; vignettes: Holo[] } | null>
}

// One frame of the section. Outside the component because it mutates three.js objects every frame.
function stepFixes({ g, st, progress, reduce, world, hologram }: Ctx, state: RootState, delta: number) {
  const w = world.current
  if (!w) return
  const dt = Math.min(delta, 0.05), t = state.clock.elapsedTime
  const { idx, f, active } = progress.current
  const stage = stageOf(f)
  if (idx !== st.shownIdx || stage !== st.shownStage) g.screen.draw(idx, stage)
  st.shownIdx = idx; st.shownStage = stage
  const k = ease((f - 0.45) / 0.3) // how fixed the current issue is

  // framing: illustration and screen on the right on wide screens, centred above the panel on phones
  const aspect = state.size.width / state.size.height
  const wide = state.size.width > 820
  if (wide) {
    w.position.set(Math.min(0.9, aspect * 0.5), 0, 0)   // the illustration and screen sit right of the copy panel
    state.camera.position.set(0.6, 1.6, 7.2)
    state.camera.lookAt(0.15 + w.position.x * 0.35, 1.05, 0)
  } else {
    // portrait: back off until the ~3.4-unit-wide scene fits, and aim low so it sits above the panel
    w.position.set(0, 0, 0)
    const z = Math.min(16, Math.max(8.6, 3.4 / (0.536 * aspect)))
    state.camera.position.set(0.35, 1.9, z)
    state.camera.lookAt(0.35, -0.2, 0)
  }

  // on a timer, never on scroll position: the section materialises when it becomes current and dematerialises when it
  // stops being current; the current issue's illustration assembles while the previous one scatters
  const toward = (v: number, goal: number, seconds: number) => (reduce ? goal : v + Math.sign(goal - v) * Math.min(Math.abs(goal - v), dt / seconds))
  st.on = toward(st.on, active ? 1 : 0, 1.1)
  g.vignettes.forEach((v, i) => {
    st.shown[i] = toward(st.shown[i], i === idx ? 1 : 0, 0.8)
    v.grp.visible = st.shown[i] > 0.002
    if (v.grp.visible) {
      v.update(t, i === idx ? k : 0, i === idx ? f : 0)
      v.grp.scale.setScalar(V_SCALE)
      v.grp.position.y = V.y + Math.sin(t * 1.4) * 0.05
    }
  })
  const h = hologram.current
  if (h) {
    const H = state.size.height, pr = state.viewport.dpr
    h.main.update(t, ease(st.on), H, pr)
    h.vignettes.forEach((hv, i) => { if (st.shown[i] > 0.002) hv.update(t, ease(st.on) * ease(st.shown[i]), H, pr) })
  }
  g.discMat.color.lerpColors(RED, GREEN, k)
}

function Environment() {
  const gl = useThree((st) => st.gl)
  const env = useMemo(() => new THREE.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture, [gl])
  useEffect(() => () => env.dispose(), [env])
  return <primitive object={env} attach="environment" />
}

function Stage({ progress, reduce }: { progress: React.RefObject<FixProgress>; reduce: boolean }) {
  const g = useMemo(() => buildFixes(), [])
  const world = useRef<THREE.Group>(null)
  const st = useRef<Live>({ shownIdx: -1, shownStage: -1, on: 0, shown: ISSUES.map(() => 0) })
  const hologram = useRef<{ main: Holo; vignettes: Holo[] } | null>(null)

  // the illustrations render as hologram particles; the incident screen stays solid so it reads
  useEffect(() => {
    if (!world.current) return
    const vignettes = g.vignettes.map((v) => holo(v.grp, { density: 7000, size: 15, sand: 0.35 }))
    const main = holo(world.current, {
      density: 1000, size: 13, sand: 1, tintK: 0.55,
      skip: (m) => { const mat = m.material as THREE.MeshPhysicalMaterial; return !!mat.map || mat.transmission > 0 },
    })
    hologram.current = { main, vignettes }
    return () => { main.dispose(); vignettes.forEach((v) => v.dispose()); hologram.current = null }
  }, [g])

  useFrame((state, delta) => stepFixes({ g, st: st.current, progress, reduce, world, hologram }, state, delta))

  return (
    <>
      <hemisphereLight args={[0xaab8ff, 0x0b0f18, 0.7]} />
      <directionalLight color={0xffe2c8} intensity={2.4} position={[2.5, 3.5, 4]} />
      <directionalLight color={0x3ee08f} intensity={3.2} position={[-3, 2.5, -2.5]} />
      <group ref={world}>
        <primitive object={g.grid} />
        <mesh material={g.discMat} rotation={[-Math.PI / 2, 0, 0]} position={[V.x, 0.005, V.z]}>
          <ringGeometry args={[0.66, 0.7, 128]} />
        </mesh>
        <group position={[0.82, 1.75, 0.1]} rotation={[0, -0.42, 0]}>
          <mesh geometry={g.screenGeo}>
            <meshPhysicalMaterial color={0xffffff} roughness={0.1} transmission={1} thickness={0.2} transparent opacity={0.35} />
          </mesh>
          <mesh position={[0, 0, 0.025]}>
            <planeGeometry args={[1.48, 0.9]} />
            <meshBasicMaterial map={g.screen.tex} transparent toneMapped={false} />
          </mesh>
        </group>
        {g.vignettes.map((v, i) => <primitive key={i} object={v.grp} />)}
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

