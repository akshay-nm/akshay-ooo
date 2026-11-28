// The home hero, in metal sand, floating in space like the original. The same story, told with surfaces and streams:
//   chaos   a tangled sand knot churns in the middle
//   plan    seven contracts appear as thin sand tubes between where the contexts will be, each drawn by a stream
//   bounds  the knot fades; the five context blocks appear as a sparse outline of grains
//   build   the blocks fill in and start their own calm streams
//   verify  events run along the tubes block to block (acks come back), an agent orb floats between blocks through a
//           "plan + tests" ring, and the cursor drops rust-red bugs onto the nearest block, which streams them away
// Scrolling away fades everything out grain by grain; scrolling back brings it back.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Look } from './emitters'
import { grainsFromGeometry, sandSurface, type SandSurface, type Stream } from './sandSurface'
import { createStage } from './stage'
import { heroStore, PHASE, phaseAt } from '../home/heroStore'

const LOOK: Look = { light: new THREE.Vector3(-0.6, 0.5, 0.7), fogColor: new THREE.Color(0.03, 0.035, 0.05), fogNear: 10, fogFar: 22, grain: 4, maxPx: 2.8 }
const BRONZE: [THREE.Color, THREE.Color] = [new THREE.Color(0.32, 0.16, 0.07), new THREE.Color(0.8, 0.52, 0.25)]
const COPPER: [THREE.Color, THREE.Color] = [new THREE.Color(0.3, 0.13, 0.06), new THREE.Color(0.7, 0.36, 0.16)]
const GOLD: [THREE.Color, THREE.Color] = [new THREE.Color(0.55, 0.32, 0.12), new THREE.Color(1.0, 0.8, 0.4)]
const PLATINUM: [THREE.Color, THREE.Color] = [new THREE.Color(0.5, 0.55, 0.62), new THREE.Color(0.95, 1.0, 1.08)]
const EVENT: [THREE.Color, THREE.Color] = [new THREE.Color(0.95, 0.72, 0.34), new THREE.Color(1.15, 0.92, 0.5)]
const ACK: [THREE.Color, THREE.Color] = [new THREE.Color(0.95, 0.9, 0.8), new THREE.Color(1.2, 1.15, 1.05)]
const RUST: [THREE.Color, THREE.Color] = [new THREE.Color(0.6, 0.1, 0.05), new THREE.Color(1.0, 0.28, 0.12)]
const FLARE = { event: new THREE.Color(1.0, 0.8, 0.4), ack: new THREE.Color(1.0, 0.97, 0.9), agent: new THREE.Color(0.8, 0.9, 1.1), verified: new THREE.Color(0.35, 1.3, 0.7), bug: new THREE.Color(1.0, 0.3, 0.15) }

// the original hero's layout
const CONTEXTS = [
  { name: 'Billing', p: new THREE.Vector3(-2.9, 0.5, 0), h: 1.0 },
  { name: 'Accounts', p: new THREE.Vector3(0.1, 1.8, -1.6), h: 1.15 },
  { name: 'Jobs', p: new THREE.Vector3(3.0, 0.3, 0.1), h: 0.9 },
  { name: 'Notifications', p: new THREE.Vector3(1.5, -1.5, 1.6), h: 1.05 },
  { name: 'Files', p: new THREE.Vector3(-1.7, -1.5, 1.7), h: 0.85 },
]
const LINKS: Array<[number, number]> = [[0, 1], [1, 2], [0, 4], [4, 3], [2, 3], [1, 3], [0, 2]]
const GATE = new THREE.Vector3(0.1, 0.1, 0.9)
const BUGS_PER_BLOCK = 4
const TUBE_R = 0.045

// contracts: curves between contexts, lifted in the middle (as before), stopping at each block's edge
const curves = LINKS.map(([a, b]) => {
  const A = CONTEXTS[a].p, B = CONTEXTS[b].p
  const mid = A.clone().add(B).multiplyScalar(0.5).add(new THREE.Vector3(0, 0.9, 0.4))
  const full = new THREE.CatmullRomCurve3([A, mid, B])
  return new THREE.CatmullRomCurve3(full.getSpacedPoints(40).slice(5, 36))   // trim the ends that sit inside the blocks
})
const strata = (p: THREE.Vector3) => 0.5 + 0.3 * Math.sin(p.y * 9 + Math.sin(p.x * 1.7) * 1.5) + (Math.random() - 0.5) * 0.25

export function mountSandHero(canvas: HTMLCanvasElement, labelsRoot: HTMLElement, opts: { reduce?: boolean } = {}) {
  const stage = createStage(canvas, { fov: 34, bloom: 0.4 })
  const world = new THREE.Group()
  stage.scene.add(world)

  // chaos: a tangled knot, churning toward six scattered sinks
  const knotGrains = grainsFromGeometry(new THREE.TorusKnotGeometry(0.9, 0.18, 220, 20, 3, 7), { density: 3200, palette: COPPER, lum: strata })
  const knot = sandSurface(knotGrains, LOOK, {
    grain: 4,
    streams: Array.from({ length: 6 }, () => ({
      sink: new THREE.Vector3().randomDirection().multiplyScalar(2.5), emitters: 60, perEmitter: 3, speed: 0.35, life: [0.8, 1.8] as [number, number], width: 0.02,
    })),
  })
  knot.object.position.set(0, 0.2, 0.3)

  // contracts: thin tubes; a stream each way along each (events one way, acks the other)
  const tubes = curves.map((curve) => {
    const geo = new THREE.TubeGeometry(curve, 160, TUBE_R, 10, false)
    const along = (s: number) => curve.getPointAt(s)
    const stream = (rev: boolean, color: [THREE.Color, THREE.Color], emitters: number): Stream => ({
      from: { at: along(rev ? 0.99 : 0.01), radius: TUBE_R * 2 }, via: [0.25, 0.5, 0.75].map((s) => along(rev ? 1 - s : s)), sink: along(rev ? 0 : 1),
      emitters, perEmitter: 6, speed: 1.1, life: [3.2, 4.2], width: 0.01, color, on: 0,
    })
    return sandSurface(grainsFromGeometry(geo, { density: 5500, palette: BRONZE }), LOOK, { grain: 3.6, steps: 260, streams: [stream(false, EVENT, 24), stream(true, ACK, 16)] })
  })

  // the contexts, each with a pool of bug streams that can be re-aimed wherever the cursor drops a bug
  const blocks = CONTEXTS.map((c) => {
    const geo = new RoundedBoxGeometry(1.15, c.h, 1.0, 4, 0.12)
    const grains = grainsFromGeometry(geo, { density: 2800, palette: BRONZE, lum: strata })
    const s = sandSurface(grains, LOOK, {
      grain: 4,
      streams: [
        { sink: new THREE.Vector3(0, -3, 1.5), emitters: 110, perEmitter: 4, speed: 0.08, life: [2, 5], on: 0 },   // down the front
        { sink: new THREE.Vector3(0, 4, -2), emitters: 60, perEmitter: 4, speed: 0.06, life: [2, 5], on: 0 },      // up over the back
      ],
    })
    const bugs = sandSurface(grains, LOOK, {
      grain: 4.5, bed: false,
      streams: Array.from({ length: BUGS_PER_BLOCK }, () => ({ sink: new THREE.Vector3(0, -2, -2), emitters: 6, perEmitter: 4, speed: 0.25, life: [1.5, 2.5] as [number, number], width: 0.02, color: RUST, on: 0 })),
    })
    const group = new THREE.Group()
    group.position.copy(c.p); group.add(s.object, bugs.object)
    return { s, bugs, group, slot: 0, box: new THREE.Box3(new THREE.Vector3(-0.58, -c.h / 2, -0.5), new THREE.Vector3(0.58, c.h / 2, 0.5)) }
  })

  // the gate: a ring standing in space; sand runs round it both ways
  const gate = sandSurface(grainsFromGeometry(new THREE.TorusGeometry(0.42, 0.05, 20, 96), { density: 5000, palette: GOLD }), LOOK, {
    grain: 3.6,
    streams: [new THREE.Vector3(0, -1.5, 0), new THREE.Vector3(0, 1.5, 0)].map((sink) => ({ sink, emitters: 40, perEmitter: 4, speed: 0.15, life: [2, 4] as [number, number] })),
  })
  gate.object.position.copy(GATE)
  const agent = sandSurface(grainsFromGeometry(new THREE.SphereGeometry(0.14, 32, 16), { density: 9000, palette: PLATINUM }), LOOK, {
    grain: 3.6,
    streams: [new THREE.Vector3(0, -1, 0.3), new THREE.Vector3(0, 1, -0.3)].map((sink) => ({ sink, emitters: 40, perEmitter: 3, speed: 0.08, life: [1.5, 3] as [number, number] })),
  })

  world.add(knot.object, ...tubes.map((t) => t.object), ...blocks.map((b) => b.group), gate.object, agent.object)
  const surfaces: SandSurface[] = [knot, ...tubes, ...blocks.flatMap((b) => [b.s, b.bugs]), gate, agent]

  // labels: HTML, pinned to their surfaces
  const label = (html: string, ai = false) => {
    const el = document.createElement('div')
    el.className = ai ? 'label3d ai' : 'label3d'; el.innerHTML = html
    Object.assign(el.style, { position: 'absolute', left: '0', top: '0', opacity: '0', transition: 'opacity .6s' })
    labelsRoot.appendChild(el)
    return el
  }
  const labels = [
    ...CONTEXTS.map((c, i) => ({ el: label(`<b>ctx</b> ${c.name}`), at: () => blocks[i].group.position.clone().setY(blocks[i].group.position.y + c.h / 2 + 0.35), shown: () => blocks[i].s.shown })),
    { el: label('<b>gate</b> plan + tests', true), at: () => GATE.clone().setY(GATE.y - 0.55), shown: () => gate.shown },
    { el: label('<b>ai</b> agent', true), at: () => agent.object.position.clone().setY(agent.object.position.y + 0.32), shown: () => agent.shown },
  ]

  // ---------- the story ----------
  let start = 0, scroll = 0, clockNow = 0
  let queue: Array<{ at: number; run: () => void }> = []
  const later = (at: number, run: () => void) => queue.push({ at, run })
  let nextEvent = 0, hop: null | { curve: THREE.CatmullRomCurve3; t: number; to: number; passed: boolean } = null, agentAt = 0, lastBug = 0

  const burst = (s: SandSurface, i: number, seconds: number) => { s.setStream(i, 1); later(clockNow + seconds, () => s.setStream(i, 0)) }
  const sendEvent = (link: number, forward: boolean) => {
    const [a, b] = LINKS[link], from = forward ? a : b, to = forward ? b : a
    const travel = curves[link].getLength() / 1.1
    burst(tubes[link], forward ? 0 : 1, 1.4)
    heroStore.bump('ev')
    later(clockNow + travel, () => {
      blocks[to].s.flare(FLARE.event)
      burst(tubes[link], forward ? 1 : 0, 1.0)   // the ack comes back
      later(clockNow + travel, () => { blocks[from].s.flare(FLARE.ack, 0.7); heroStore.bump('ok') })
    })
  }
  const reset = () => {
    start = clockNow; queue = []; hop = null; agentAt = 0; nextEvent = 0
    tubes.forEach((t) => { t.setStream(0, 0, true); t.setStream(1, 0, true) })
  }
  let seenReplays = heroStore.getReplays()
  const unsub = heroStore.subscribe(() => { if (heroStore.getReplays() !== seenReplays) { seenReplays = heroStore.getReplays(); reset() } })

  // bugs: the cursor drops rust-red grains onto the nearest block, where they stream away over its surface
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), inv = new THREE.Matrix4(), local = new THREE.Ray(), hit = new THREE.Vector3(), c0 = new THREE.Vector3()
  const onMove = (e: PointerEvent) => {
    const story = opts.reduce ? 99 : clockNow - start
    if (story < PHASE.verify || scroll > 0.12 || clockNow - lastBug < 0.14) return
    const r = canvas.getBoundingClientRect()
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    if (Math.abs(ndc.x) > 1 || Math.abs(ndc.y) > 1) return
    ray.setFromCamera(ndc, stage.camera)
    let best = -1, bd = Infinity
    blocks.forEach((b, i) => { const d = ray.ray.distanceToPoint(b.group.getWorldPosition(c0)); if (d < bd) { bd = d; best = i } })
    if (best < 0 || bd > 2.5) return
    lastBug = clockNow
    const b = blocks[best]
    inv.copy(b.group.matrixWorld).invert()
    local.copy(ray.ray).applyMatrix4(inv)
    if (!local.intersectBox(b.box, hit)) b.box.clampPoint(local.closestPointToPoint(c0.set(0, 0, 0), hit), hit)   // missed: the nearest point on the block
    const slot = b.slot++ % BUGS_PER_BLOCK
    b.bugs.retrace(slot, { at: hit.clone(), radius: 0.1 }, new THREE.Vector3(0, -2, -2))   // carried down and round the back
    b.bugs.setStream(slot, 1, true)
    later(clockNow + 1.8, () => b.bugs.setStream(slot, 0))
    later(clockNow + 0.35, () => { b.s.flare(FLARE.bug, 0.8) })
  }
  addEventListener('pointermove', onMove)

  const target = new THREE.Vector3()
  stage.onFrame(({ clock, dt, sizeScale, pr, pointer }) => {
    clockNow = clock
    const story = opts.reduce ? 99 : clock - start
    heroStore.setPhase(phaseAt(story))
    const here = scroll <= 0.12
    const due = queue.filter((q) => q.at <= clock); queue = queue.filter((q) => q.at > clock); due.forEach((q) => q.run())

    // chaos: the knot, until the boundaries form
    knot.show(here && story < PHASE.bounds + 0.4)
    knot.object.rotation.set(clock * 0.07, clock * 0.11, 0)
    // plan: each tube appears with a stream running its length
    tubes.forEach((t, i) => {
      const at = PHASE.plan + i * 0.18
      t.show(here && story >= at)
      if (story >= at && story < PHASE.verify) t.setStream(0, story < at + 1.4 ? 1 : 0)
    })
    // boundaries: a sparse outline of each block; build: filled in, with its own streams
    blocks.forEach((b, i) => {
      const built = story >= PHASE.build + i * 0.2
      b.s.show(!here ? 0 : built ? 1 : story >= PHASE.bounds + i * 0.15 ? 0.3 : 0)
      b.s.setStream(0, built && story >= PHASE.build + i * 0.2 + 0.8 ? 1 : 0); b.s.setStream(1, built && story >= PHASE.build + i * 0.2 + 0.8 ? 1 : 0)
      b.bugs.show(here)
      // the gentle float the old boxes had
      b.group.position.y = CONTEXTS[i].p.y + Math.sin(clock * 0.8 + i * 1.3) * 0.06
      b.group.rotation.y = Math.sin(clock * 0.3 + i * 1.3) * 0.2
    })
    const verifying = here && story >= PHASE.verify
    gate.show(verifying); agent.show(verifying)
    gate.object.quaternion.copy(world.quaternion).invert().multiply(stage.camera.quaternion)   // the ring faces the viewer, whatever the world's turn

    // verify: events, and the agent floating between blocks through the gate
    if (verifying && clock > nextEvent) { sendEvent((Math.random() * LINKS.length) | 0, Math.random() > 0.5); nextEvent = clock + 1.0 + Math.random() * 1.0 }
    const edge = (i: number) => blocks[i].group.position.clone().add(GATE.clone().sub(blocks[i].group.position).normalize().multiplyScalar(0.75))
    if (verifying && story > PHASE.verify + 0.3) {
      if (!hop) {
        let to: number
        do { to = (Math.random() * CONTEXTS.length) | 0 } while (to === agentAt)
        const facing = stage.camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(0.5)
        hop = { to, t: 0, passed: false, curve: new THREE.CatmullRomCurve3([agent.object.position.clone(), GATE.clone().sub(facing), GATE.clone().add(facing), edge(to)]) }
      }
      hop.t += dt / 1.8
      const k = THREE.MathUtils.smootherstep(Math.min(hop.t, 1), 0, 1)
      hop.curve.getPointAt(THREE.MathUtils.clamp(k, 0, 1), agent.object.position)
      if (!hop.passed && k > 0.5) { hop.passed = true; gate.flare(FLARE.verified) }
      if (hop.t >= 1) {
        agentAt = hop.to; blocks[hop.to].s.flare(FLARE.agent, 0.7)
        const mine = LINKS.map((l, i) => ({ l, i })).filter(({ l }) => l[0] === hop!.to || l[1] === hop!.to)
        const pick = mine[(Math.random() * mine.length) | 0]
        sendEvent(pick.i, pick.l[0] === hop.to)
        hop = null
      }
    } else if (!hop) agent.object.position.copy(edge(0))
    agent.object.rotation.y = clock * 0.5

    surfaces.forEach((s) => s.update(clock, dt, sizeScale, pr))

    // framing, as before: the scene sits right of the headline on wide screens, centred on phones
    const aspect = stage.camera.aspect, wide = aspect > 1.1
    world.position.x = wide ? Math.min(4.4, aspect * 2.6) : 0
    world.rotation.y = -0.35 + Math.sin(clock * 0.15) * 0.12 + pointer.x * 0.5
    world.rotation.x = 0.12 + pointer.y * 0.18
    stage.camera.position.set(0, 2.6, wide ? 14 : 17)
    stage.camera.lookAt(target.set(world.position.x * 0.55, 0, 0))

    // labels follow their surfaces
    const rect = canvas.getBoundingClientRect(), v = new THREE.Vector3()
    for (const l of labels) {
      v.copy(l.at()).applyMatrix4(world.matrixWorld).project(stage.camera)
      l.el.style.transform = `translate(${((v.x + 1) / 2) * rect.width}px, ${((1 - v.y) / 2) * rect.height}px) translate(-50%, -100%)`
      l.el.style.opacity = l.shown() ? '1' : '0'
    }
  })

  return {
    // 0 at the top of the hero, 1 once it has scrolled out of view
    setScroll(v: number) { scroll = v },
    dispose() {
      unsub(); removeEventListener('pointermove', onMove)
      labels.forEach((l) => l.el.remove()); surfaces.forEach((s) => s.dispose()); stage.dispose()
    },
  }
}
