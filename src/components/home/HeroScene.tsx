'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree, type RootState } from '@react-three/fiber'
import { Html, PerformanceMonitor } from '@react-three/drei'
import { Bloom, EffectComposer, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { heroStore, PHASE, phaseAt } from './heroStore'
import { holo, type Holo } from './hologram'

const BG = '#07090F'
const GREEN = new THREE.Color('#3EE08F')
const HOT_GREEN = GREEN.clone().multiplyScalar(2.6)
const AI = new THREE.Color(0.9, 1.6, 3.0)
const RED = new THREE.Color(1.35, 0.26, 0.24)
const CALM = new THREE.Color(0.4, 1.15, 0.75)
const WHITE = new THREE.Color(1.6, 1.6, 1.6)

const CONTEXTS = [
  { name: 'Billing', p: [-2.9, 0.5, 0] },
  { name: 'Accounts', p: [0.1, 1.8, -1.6] },
  { name: 'Jobs', p: [3.0, 0.3, 0.1] },
  { name: 'Notifications', p: [1.5, -1.5, 1.6] },
  { name: 'Files', p: [-1.7, -1.5, 1.7] },
] as const
const LINKS: Array<[number, number]> = [[0, 1], [1, 2], [0, 4], [4, 3], [2, 3], [1, 3], [0, 2]]
const GATE = new THREE.Vector3(0.1, 0.1, 0.9)
const P = 420 // fragments
const TN = 110 // tangle lines
const TRAIL = 46

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const ease = (x: number) => x * x * (3 - 2 * x)
const span = (t: number, a: number, d: number) => ease(clamp01((t - a) / d))
const back = (x: number) => 1 + 2.7 * Math.pow(x - 1, 3) + 1.7 * Math.pow(x - 1, 2)
const hot = (c: THREE.Color, opacity = 1) => new THREE.MeshBasicMaterial({ color: c.clone(), toneMapped: false, transparent: true, opacity })

function Environment() {
  const gl = useThree((st) => st.gl)
  const env = useMemo(() => new THREE.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture, [gl])
  useEffect(() => () => env.dispose(), [env])
  return <primitive object={env} attach="environment" />
}

function buildSystem() {
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.07, transmission: 1, thickness: 0.9, ior: 1.45, clearcoat: 1, clearcoatRoughness: 0.08,
    attenuationColor: new THREE.Color('#b9ffd9'), attenuationDistance: 3, envMapIntensity: 0.9,
  })
  const nodes = CONTEXTS.map(() => ({
    edgeMat: new THREE.LineDashedMaterial({ color: 0x7fb4ff, dashSize: 0.08, gapSize: 0.06, transparent: true }),
    coreMat: new THREE.MeshStandardMaterial({ color: 0x06140d, emissive: GREEN, emissiveIntensity: 0.7, flatShading: true }),
    pulse: 0, pulseColor: new THREE.Color(),
  }))
  const links = LINKS.map(([a, b]) => {
    const A = new THREE.Vector3(...CONTEXTS[a].p)
    const B = new THREE.Vector3(...CONTEXTS[b].p)
    const mid = A.clone().add(B).multiplyScalar(0.5).add(new THREE.Vector3(0, 0.9, 0.4))
    const curve = new THREE.CatmullRomCurve3([A, mid, B])
    return { a, b, curve, geo: new THREE.TubeGeometry(curve, 96, 0.012, 10, false) }
  })
  const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.36, 1.36, 1.36))
  // fragments
  const parts = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.03, 2), new THREE.MeshBasicMaterial({ toneMapped: false }), P)
  parts.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  const chaos: THREE.Vector3[] = [], local: THREE.Vector3[] = [], cur: THREE.Vector3[] = [], spin: number[] = []
  for (let i = 0; i < P; i++) {
    chaos.push(new THREE.Vector3((Math.random() - 0.5) * 7.5, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5))
    local.push(new THREE.Vector3((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8))
    cur.push(chaos[i].clone()); spin.push(Math.random() * 6)
    parts.setColorAt(i, RED)
  }
  const tangleIdx = Array.from({ length: TN * 2 }, () => (Math.random() * P) | 0)
  const tangleGeo = new THREE.BufferGeometry()
  tangleGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TN * 6), 3))
  const tangleMat = new THREE.LineBasicMaterial({ color: new THREE.Color(1.6, 0.3, 0.3), transparent: true, toneMapped: false })
  const trailGeo = new THREE.BufferGeometry()
  trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL * 3), 3))
  const dustGeo = new THREE.BufferGeometry()
  const dp = new Float32Array(240 * 3)
  for (let i = 0; i < dp.length; i++) dp[i] = (Math.random() - 0.5) * (i % 3 === 1 ? 10 : 20)
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dp, 3))
  return {
    glass, nodes, links, edges, parts, chaos, local, cur, spin, tangleIdx, tangleGeo, tangleMat, trailGeo, dustGeo,
    box: new RoundedBoxGeometry(1.3, 1.3, 1.3, 8, 0.14),
    core: new THREE.IcosahedronGeometry(0.22, 1),
    tubeMat: new THREE.MeshBasicMaterial({ color: 0x2a3a52 }),
    evGeo: new THREE.CapsuleGeometry(0.055, 0.22, 8, 16), evMat: hot(HOT_GREEN),
    ackGeo: new THREE.SphereGeometry(0.05, 20, 20), ackMat: hot(WHITE),
    bugGeo: new THREE.TetrahedronGeometry(0.07), bugMat: hot(RED),
    gateMat: hot(AI.clone().multiplyScalar(0.5)),
    // <line> in JSX means the SVG element, so the trail is a plain three.js object
    trail: new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: AI.clone().multiplyScalar(0.6), toneMapped: false, transparent: true, opacity: 0.7 })),
    grid: (() => { const gh = new THREE.GridHelper(40, 40, 0x24406a, 0x14203a); (gh.material as THREE.Material).transparent = true; gh.position.y = -2.9; return gh })(),
  }
}
type System = ReturnType<typeof buildSystem>

type Traveller = { m: THREE.Mesh; link: number; forward: boolean; ack: boolean; t: number; dur: number }
type Bug = { m: THREE.Mesh; v: THREE.Vector3; age: number }

// scratch objects reused every frame
const tmp = new THREE.Vector3()
const tmp2 = new THREE.Vector3()
const dummy = new THREE.Object3D()
const col = new THREE.Color()

type Live = {
  start: number; spawn: number; travellers: Traveller[]; bugs: Bug[]
  hop: null | { curve: THREE.CatmullRomCurve3; t: number; passed: boolean; next: number }
  agentAt: number; gateFlash: number; lastBug: number; story: number; pointer: THREE.Vector2; target: THREE.Vector2; scroll: number
}
type Ctx = {
  world: React.RefObject<THREE.Group | null>; nodeRefs: React.RefObject<Array<THREE.Group | null>>; labelRefs: React.RefObject<Array<HTMLDivElement | null>>
  gateRef: React.RefObject<THREE.Mesh | null>; agentRef: React.RefObject<THREE.Mesh | null>
  gateLabel: React.RefObject<HTMLDivElement | null>; agentLabel: React.RefObject<HTMLDivElement | null>
  g: System; st: Live; reduce: boolean; hologram: React.RefObject<Holo | null>
}

// The whole story, one frame at a time. Kept outside the component: it mutates three.js objects every frame.
function stepStory({ world, nodeRefs, labelRefs, gateRef, agentRef, gateLabel, agentLabel, g, st, reduce, hologram }: Ctx, state: RootState, delta: number) {
  const camera = state.camera
    const w = world.current, gate = gateRef.current, agent = agentRef.current
    if (!w || !gate || !agent) return
    const dt = Math.min(delta, 0.05), t = state.clock.elapsedTime
    const story = (st.story = reduce ? 99 : t - st.start)
    heroStore.setPhase(phaseAt(story))

    // feedback: the node's own particles flare outward in the colour of what just happened
    const flare = (ni: number, color: THREE.Color) => { g.nodes[ni].pulse = 1; g.nodes[ni].pulseColor.copy(color) }
    const spawnEvent = (link: number, forward: boolean, ack: boolean) => {
      const m = new THREE.Mesh(ack ? g.ackGeo : g.evGeo, ack ? g.ackMat : g.evMat); w.add(m)
      st.travellers.push({ m, link, forward, ack, t: 0, dur: ack ? 1.1 : 1.6 })
      if (!ack) heroStore.bump('ev')
    }

    // framing: scene sits right on wide screens, centred on phones
    const wide = state.size.width > 820
    st.pointer.lerp(st.target, 0.05)
    w.position.x = wide ? Math.min(4.4, (state.size.width / state.size.height) * 2.6) : 0
    w.rotation.y = -0.35 + Math.sin(t * 0.15) * 0.12 + st.pointer.x * 0.5
    w.rotation.x = 0.12 + st.pointer.y * 0.18 + st.scroll * 0.35
    camera.position.set(0, 2.6 - st.scroll * 1.5, wide ? 14 : 17)
    camera.lookAt(w.position.x * 0.55, 0, 0)
    // materialise on load, dematerialise as the hero scrolls away
    hologram.current?.update(t, span(story, 0.2, 1.6) * (1 - span(st.scroll, 0.1, 0.7)), state.size.height, state.viewport.dpr)

    // plan: grid, wireframes and contracts draw in
    ;(g.grid.material as THREE.Material).opacity = span(story, PHASE.plan, 1.2) * 0.9
    g.links.forEach((l, i) => {
      const k = span(story, PHASE.plan + 0.5 + i * 0.08, 0.9)
      l.geo.setDrawRange(0, Math.floor((l.geo.index!.count * k) / 6) * 6)
    })
    const buildK = span(story, PHASE.build, 0.8)
    nodeRefs.current.forEach((n, i) => {
      if (!n) return
      const u = g.nodes[i], base = CONTEXTS[i].p
      n.position.y = base[1] + Math.sin(t * 0.8 + i * 1.3) * 0.12
      n.rotation.y = Math.sin(t * 0.3 + i * 1.3) * 0.25
      const e = span(story, PHASE.plan + i * 0.15, 0.6)
      const [box, edges, core] = n.children as [THREE.Mesh, THREE.LineSegments, THREE.Mesh]
      edges.scale.setScalar(Math.max(0.001, e))
      u.edgeMat.opacity = 0.9 - buildK * 0.72
      u.edgeMat.color.setHex(buildK > 0.5 ? 0xffffff : 0x7fb4ff)
      const b = clamp01((story - PHASE.build - i * 0.12) / 0.6)
      box.scale.setScalar(Math.max(0.001, back(b)))
      u.pulse = Math.max(0, u.pulse - dt * 2.2)
      core.scale.setScalar(Math.max(0.001, b) * (1 + u.pulse * 0.35))
      box.userData.pulse = u.pulse; box.userData.pulseColor = u.pulseColor
      u.coreMat.emissiveIntensity = 0.7 + u.pulse * 5
      core.rotation.x += dt * 0.6; core.rotation.y += dt * 0.9
      const lbl = labelRefs.current[i]
      if (lbl) {
        // dim labels that land behind the headline column so they don't fight the copy
        const behindCopy = wide && n.getWorldPosition(tmp).project(camera).x < -0.1
        lbl.style.opacity = String(e * (behindCopy ? 0.2 : 1))
      }
    })

    // fragments: jitter in chaos, then fly to their boundary and calm down
    for (let i = 0; i < P; i++) {
      const k = ease(clamp01((story - PHASE.bounds - (i % 50) * 0.022) / 1.0))
      const home = nodeRefs.current[i % CONTEXTS.length]
      if (!home) continue
      const a = t * 0.5 + g.spin[i], c = Math.cos(a), sn = Math.sin(a), L = g.local[i]
      tmp.set(L.x * c - L.z * sn, L.y, L.x * sn + L.z * c).add(home.position)
      tmp2.copy(g.chaos[i])
      tmp2.x += Math.sin(t * 9 + i) * 0.06 * (1 - k); tmp2.y += Math.cos(t * 11 + i * 2) * 0.06 * (1 - k)
      g.cur[i].lerpVectors(tmp2, tmp, k)
      dummy.position.copy(g.cur[i])
      dummy.rotation.set(t * 3 * (1 - k) + i, t * 2 * (1 - k) + i, 0)
      dummy.scale.setScalar(1 - 0.35 * k)
      dummy.updateMatrix(); g.parts.setMatrixAt(i, dummy.matrix)
      g.parts.setColorAt(i, col.copy(RED).lerp(CALM, k))
    }
    g.parts.instanceMatrix.needsUpdate = true
    if (g.parts.instanceColor) g.parts.instanceColor.needsUpdate = true
    g.tangleMat.opacity = (1 - span(story, PHASE.bounds, 0.8)) * (0.35 + Math.random() * 0.25)
    const tp = g.tangleGeo.attributes.position.array as Float32Array
    for (let j = 0; j < TN * 2; j++) { const p = g.cur[g.tangleIdx[j]]; tp[j * 3] = p.x; tp[j * 3 + 1] = p.y; tp[j * 3 + 2] = p.z }
    g.tangleGeo.attributes.position.needsUpdate = true

    // verify: events and the checks that come back
    if (story >= PHASE.verify) {
      st.spawn -= dt
      if (st.spawn <= 0) { st.spawn = 0.4 + Math.random() * 0.5; spawnEvent((Math.random() * LINKS.length) | 0, Math.random() > 0.5, false) }
    }
    for (let i = st.travellers.length - 1; i >= 0; i--) {
      const tr = st.travellers[i]; tr.t += dt / tr.dur
      const k = THREE.MathUtils.smootherstep(Math.min(tr.t, 1), 0, 1)
      const u = clamp01(tr.forward ? k : 1 - k) // float rounding can push k past 1
      const curve = g.links[tr.link].curve
      curve.getPointAt(u, tmp); curve.getPointAt(clamp01(u + (tr.forward ? 0.01 : -0.01)), tmp2)
      tr.m.position.copy(tmp); tr.m.lookAt(tmp2); tr.m.rotateX(Math.PI / 2)
      if (tr.t >= 1) {
        const ni = tr.forward ? LINKS[tr.link][1] : LINKS[tr.link][0]
        w.remove(tr.m); st.travellers.splice(i, 1)
        if (!tr.ack) { flare(ni, GREEN); spawnEvent(tr.link, !tr.forward, true) }
        else { flare(ni, WHITE); heroStore.bump('ok') }
      }
    }

    // AI agent: fast, but every trip goes through the plan + tests gate
    const agentK = span(story, PHASE.verify, 0.5)
    agent.visible = gate.visible = agentK > 0.01
    if (gateLabel.current) gateLabel.current.style.opacity = String(agentK)
    if (agentLabel.current) agentLabel.current.style.opacity = String(agentK)
    gate.scale.setScalar(Math.max(0.001, agentK) * (1 + st.gateFlash * 0.25))
    gate.quaternion.copy(camera.quaternion)
    st.gateFlash = Math.max(0, st.gateFlash - dt * 2.5)
    gate.userData.pulse = st.gateFlash; gate.userData.pulseColor = HOT_GREEN
    g.gateMat.color.copy(AI).multiplyScalar(0.5).lerp(HOT_GREEN, st.gateFlash)
    if (story >= PHASE.verify + 0.3) {
      if (!st.hop) {
        let next: number
        do { next = (Math.random() * CONTEXTS.length) | 0 } while (next === st.agentAt)
        const to = nodeRefs.current[next]!.position.clone()
        st.hop = { curve: new THREE.CatmullRomCurve3([agent.position.clone(), GATE.clone().setZ(GATE.z - 0.05), GATE.clone().setZ(GATE.z + 0.05), to]), t: 0, passed: false, next }
      }
      const hop = st.hop
      hop.t += dt / 1.5
      const k = THREE.MathUtils.smootherstep(Math.min(hop.t, 1), 0, 1)
      hop.curve.getPointAt(clamp01(k), agent.position)
      if (!hop.passed && k > 0.5) { hop.passed = true; st.gateFlash = 1 }
      if (hop.t >= 1) {
        st.agentAt = hop.next; flare(hop.next, AI)
        const mine = g.links.map((l, i) => ({ l, i })).filter(({ l }) => l.a === hop.next || l.b === hop.next)
        const pick = mine[(Math.random() * mine.length) | 0]
        spawnEvent(pick.i, pick.l.a === hop.next, false)
        st.hop = null
      }
      const tr = g.trailGeo.attributes.position.array as Float32Array
      tr.copyWithin(3, 0, (TRAIL - 1) * 3); tr[0] = agent.position.x; tr[1] = agent.position.y; tr[2] = agent.position.z
      g.trailGeo.attributes.position.needsUpdate = true
    } else if (!st.hop) agent.position.set(...CONTEXTS[0].p)

    // bugs: drift, get pulled into the nearest boundary, get caught
    for (let i = st.bugs.length - 1; i >= 0; i--) {
      const b = st.bugs[i]; b.age += dt
      let near = 0, d = Infinity
      nodeRefs.current.forEach((n, ni) => { if (!n) return; const dd = n.position.distanceToSquared(b.m.position); if (dd < d) { d = dd; near = ni } })
      const np = nodeRefs.current[near]!.position
      if (b.age > 0.35) b.v.addScaledVector(tmp.copy(np).sub(b.m.position), dt * 9)
      b.v.multiplyScalar(0.94)
      b.m.position.addScaledVector(b.v, dt); b.m.rotation.x += dt * 8; b.m.rotation.y += dt * 6
      if (b.age > 0.35 && Math.sqrt(d) < 0.55) {
        w.remove(b.m); st.bugs.splice(i, 1); flare(near, HOT_GREEN); heroStore.bump('bug')
      }
    }

}

function StorySystem({ reduce }: { reduce: boolean }) {
  const world = useRef<THREE.Group>(null)
  const nodeRefs = useRef<Array<THREE.Group | null>>([])
  const labelRefs = useRef<Array<HTMLDivElement | null>>([])
  const gateRef = useRef<THREE.Mesh>(null)
  const agentRef = useRef<THREE.Mesh>(null)
  const gateLabel = useRef<HTMLDivElement>(null)
  const agentLabel = useRef<HTMLDivElement>(null)
  const hologram = useRef<Holo | null>(null)
  const { camera, gl, size, clock } = useThree()

  const g = useMemo(() => buildSystem(), [])

  // live state (mutated every frame, never triggers renders)
  const s = useRef<Live>({
    start: 0, spawn: 0, travellers: [] as Traveller[], bugs: [] as Bug[],
    hop: null as null | { curve: THREE.CatmullRomCurve3; t: number; passed: boolean; next: number },
    agentAt: 0, gateFlash: 0, lastBug: 0, story: 0, pointer: new THREE.Vector2(), target: new THREE.Vector2(), scroll: 0,
  })

  useEffect(() => {
    const st = s.current
    const reset = () => {
      const w = world.current
      st.start = clock.elapsedTime
      ;[...st.travellers.map((x) => x.m), ...st.bugs.map((x) => x.m)].forEach((m) => w?.remove(m))
      st.travellers = []; st.bugs = []; st.hop = null; st.agentAt = 0
      g.cur.forEach((c, i) => c.copy(g.chaos[i]))
      ;(g.trailGeo.attributes.position.array as Float32Array).fill(0)
    }
    reset()
    let seen = heroStore.getReplays()
    const unsub = heroStore.subscribe(() => { if (heroStore.getReplays() !== seen) { seen = heroStore.getReplays(); reset() } })
    const onMove = (e: PointerEvent) => st.target.set(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5)
    const onScroll = () => { st.scroll = Math.min(1, scrollY / Math.max(1, size.height)) }
    addEventListener('pointermove', onMove)
    addEventListener('scroll', onScroll, { passive: true })
    return () => { unsub(); removeEventListener('pointermove', onMove); removeEventListener('scroll', onScroll) }
  }, [g, clock, size.height])

  // everything in the world renders as hologram particles; the contract tubes keep their draw-in
  useEffect(() => {
    if (!world.current) return
    const h = holo(world.current, { density: 180, size: 22, glow: 1, sand: 1, tintK: 0.6, skip: (m) => m.geometry.type === 'TubeGeometry' })
    hologram.current = h
    return () => { h.dispose(); hologram.current = null }
  }, [])

  // throwing bugs at the system
  useEffect(() => {
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(), hit = new THREE.Vector3()
    const onMove = (e: PointerEvent) => {
      const st = s.current, w = world.current
      if (!w || st.story < PHASE.verify || st.bugs.length > 40 || performance.now() - st.lastBug < 55) return
      st.lastBug = performance.now()
      const r = gl.domElement.getBoundingClientRect()
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
      ray.setFromCamera(ndc, camera)
      plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()).negate(), w.getWorldPosition(new THREE.Vector3()))
      if (!ray.ray.intersectPlane(plane, hit)) return
      const m = new THREE.Mesh(g.bugGeo, g.bugMat)
      m.position.copy(w.worldToLocal(hit.clone()))
      w.add(m)
      st.bugs.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2), age: 0 })
    }
    gl.domElement.addEventListener('pointermove', onMove)
    return () => gl.domElement.removeEventListener('pointermove', onMove)
  }, [gl, camera, g])


  useFrame((state, delta) => stepStory({ world, nodeRefs, labelRefs, gateRef, agentRef, gateLabel, agentLabel, g, st: s.current, reduce, hologram }, state, delta))

  return (
    <>
      <primitive object={g.grid} />
      <points geometry={g.dustGeo}><pointsMaterial color={0x5b6b80} size={0.03} transparent opacity={0.6} /></points>
      <pointLight color={GREEN} intensity={18} distance={12} decay={2} position={[0, 0.5, 1]} />
      <group ref={world}>
        {CONTEXTS.map((c, i) => (
          <group key={c.name} ref={(el) => { nodeRefs.current[i] = el }} position={c.p as unknown as [number, number, number]}>
            <mesh geometry={g.box} material={g.glass} scale={0.001} />
            <lineSegments geometry={g.edges} material={g.nodes[i].edgeMat} onUpdate={(self) => self.computeLineDistances()} />
            <mesh geometry={g.core} material={g.nodes[i].coreMat} scale={0.001} />
            <Html position={[0, 1.0, 0]} center zIndexRange={[1, 0]}>
              <div className="label3d" ref={(el) => { labelRefs.current[i] = el }} style={{ opacity: 0 }}><b>ctx</b> {c.name}</div>
            </Html>
          </group>
        ))}
        {g.links.map((l, i) => <mesh key={i} geometry={l.geo} material={g.tubeMat} />)}
        <primitive object={g.parts} />
        <lineSegments geometry={g.tangleGeo} material={g.tangleMat} />
        <mesh ref={gateRef} position={GATE} material={g.gateMat}>
          <torusGeometry args={[0.42, 0.018, 12, 128]} />
          <Html position={[0, -0.62, 0]} center zIndexRange={[1, 0]}>
            <div className="label3d ai" ref={gateLabel} style={{ opacity: 0 }}><b>gate</b> plan + tests</div>
          </Html>
        </mesh>
        <mesh ref={agentRef}>
          <sphereGeometry args={[0.1, 32, 32]} />
          <meshBasicMaterial color={AI} toneMapped={false} />
          <Html position={[0, 0.32, 0]} center zIndexRange={[1, 0]}>
            <div className="label3d ai" ref={agentLabel} style={{ opacity: 0 }}><b>ai</b> agent</div>
          </Html>
        </mesh>
        <primitive object={g.trail} />
      </group>
    </>
  )
}

export default function HeroScene() {
  const wrap = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(true)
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
        frameloop={reduce ? 'demand' : visible ? 'always' : 'never'}
        camera={{ fov: 34, near: 0.1, far: 100, position: [0, 2.6, 14] }}
        gl={{ antialias: false, powerPreference: 'high-performance' }}
      >
        <PerformanceMonitor onDecline={() => setDpr(1)} />
        <color attach="background" args={[BG]} />
        <fog attach="fog" args={[BG, 13, 28]} />
        <ambientLight intensity={0.25} />
        <Environment />
        <StorySystem reduce={reduce} />
        <EffectComposer multisampling={4}>
          <Bloom mipmapBlur luminanceThreshold={1} intensity={0.9} radius={0.6} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      </Canvas>
    </div>
  )
}
