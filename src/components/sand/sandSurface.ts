// Any 3D surface drawn as metal sand, with streams of grains flowing across it toward sinks.
//
// The surface itself is a bed of still grains that shimmer. A stream is a sink plus emitters: birth spots on the surface.
// From each emitter a path is traced across the surface toward the sink (through optional waypoints): step toward the
// target within the surface's plane, snap back onto the surface, repeat. So streams bend around the shape and never
// leave it. Each emitter keeps a few grains in flight along its path; each travels at the stream's speed for its
// lifespan, then is born again. Grains facing away from the camera are hidden, and everything fades in and out grain by
// grain. Streams can be turned up and down live (setStream), re-traced from a new spot (retrace), and the whole surface
// can flare (flare): a subset of grains firing, like neurons.
//
//   const grains = grainsFromGeometry(new THREE.TorusKnotGeometry(), { density: 5000, palette: [dark, light] })
//   const surface = sandSurface(grains, LOOK, { grain: 4, streams: [{ sink: new THREE.Vector3(0, -3, 0), emitters: 400 }] })
//   scene.add(surface.object); surface.show(true); ...each frame: surface.update(clock, dt, sizeScale, pixelRatio)
import * as THREE from 'three'
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js'
import type { Look } from './emitters'

// a surface's grains: positions and surface normals in its own coordinates, and each grain's base colour
export type Grains = { position: Float32Array; normal: Float32Array; color: Float32Array }

export type Stream = {
  sink: THREE.Vector3                         // where it flows to (surface coordinates)
  via?: THREE.Vector3[]                       // waypoints on the way, in order
  emitters: number                            // birth spots on the surface
  from?: { at: THREE.Vector3; radius: number }   // pick the birth spots near here (default: anywhere on the surface)
  perEmitter?: number                         // grains in flight per emitter (default 4)
  speed?: number                              // units per second along the surface (default 0.05)
  life?: [number, number]                     // seconds a grain lives, min..max (default 2..4)
  width?: number                              // how far grains spread across the stream (default 0.012)
  color?: [THREE.Color, THREE.Color]          // each grain picks a colour in this range (default: the bed's colour where it was born, a touch brighter)
  on?: number                                 // starting intensity, 0..1 (default 1)
}
export type SurfaceOpts = {
  grain?: number                              // grain size for this surface (default: the look's)
  streams?: Stream[]                          // up to MAX_STREAMS
  bed?: boolean                               // draw the surface's own still grains (default true); false = streams only
  fadeBelow?: { y: number; soft: number }     // a soft bottom edge (a neck, a crop): grains fade out toward y
  breathe?: number                            // still grains drift this far along their normal and back
  fadeSeconds?: number                        // time to fade fully in or out
  steps?: number                              // longest stream path, in steps (default 48; long thin shapes like tubes need more)
}

const MAX_STREAMS = 32

// ---------- shaders ----------
const shade = (look: Look) => /* glsl */ `
  float hash(float n) { return fract(sin(n) * 43758.5453); }
  // metal grain: raking light, a slowly tilting facet for glints, a faint flicker, a flare, distance haze
  vec3 shade(vec3 base, vec3 n, vec4 mv, float seed, float lift) {
    base *= mix(0.85, 1.1, hash(seed * 7.1));
    vec3 vl = normalize(mat3(viewMatrix) * normalize(vec3(${look.light.toArray().map((c) => c.toFixed(3)).join(', ')})));
    vec3 vn = normalize(normalMatrix * n), v = normalize(-mv.xyz);
    float diff = max(dot(vn, vl), 0.0);
    float a = uClock * mix(0.25, 0.7, hash(seed * 5.3)) + seed * 40.0;
    vec3 jit = vec3(hash(seed * 11.0), hash(seed * 19.0), hash(seed * 23.0)) - 0.5;
    vec3 facet = normalize(vn + 0.9 * vec3(jit.x * cos(a) - jit.z * sin(a), jit.y * cos(a * 0.7), jit.x * sin(a) + jit.z * cos(a)));
    float glint = pow(max(dot(facet, normalize(vl + v)), 0.0), 90.0);
    float flicker = 0.92 + 0.08 * sin(uClock * mix(0.6, 1.6, hash(seed * 2.7)) + seed * 60.0);
    float fire = uFlare * step(0.62, hash(seed * 13.7)) * (0.6 + 0.4 * sin(seed * 90.0 + uClock * 8.0));   // neurons firing
    vec3 col = base * (0.12 + 1.5 * diff) * flicker * (1.0 + lift) + vec3(1.0, 0.86, 0.6) * glint * 2.0 + uFlareColor * fire * 2.0;
    return mix(col, vec3(${look.fogColor.toArray().map((c) => c.toFixed(3)).join(', ')}), smoothstep(${look.fogNear.toFixed(1)}, ${look.fogFar.toFixed(1)}, -mv.z));
  }
  // fade in/out grain by grain, the soft bottom edge, and hiding the far side
  float visible(float seed, vec3 local, vec3 n, vec4 mv) {
    float th = hash(seed * 61.0) * 0.7, g = smoothstep(th, th + 0.3, uShow);
    if (uFadeSoft > 0.0) g *= smoothstep(uFadeY, uFadeY + uFadeSoft, local.y);
    return g * smoothstep(-0.05, 0.2, dot(normalize(normalMatrix * n), normalize(-mv.xyz)));
  }
  float pointSize(float seed, float g, vec4 mv) {
    return min(uSize * uPR * mix(0.6, 1.4, pow(hash(seed * 3.3), 2.0)) * g / max(-mv.z, 0.1), ${look.maxPx.toFixed(1)} * uPR);
  }`
const common = /* glsl */ `
  uniform float uShow, uClock, uPR, uSize, uFadeY, uFadeSoft, uFlare;
  uniform vec3 uFlareColor;
  varying vec3 vColor;`

const bedVert = (look: Look) => /* glsl */ `
  ${common}
  uniform float uBreathe;
  attribute vec3 aNormal, aColor;
  attribute float aRand;
  ${shade(look)}
  void main() {
    vec3 p = position + aNormal * sin(uClock * 1.3 + aRand * 40.0) * uBreathe;   // breathing: a hair's width, and back
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = pointSize(aRand, visible(aRand, position, aNormal, mv), mv);
    vColor = shade(aColor, aNormal, mv, aRand, 0.0);
  }`

const streamVert = (look: Look, STEPS: number) => /* glsl */ `
  ${common}
  uniform sampler2D uPathP, uPathN;   // rows: one traced path per emitter; columns: steps along it. P.w = 1 while the path moves
  uniform float uStepLen, uOn[${MAX_STREAMS}];
  attribute float aRow, aStream, aSeed, aSpeed, aLife, aWidth;
  attribute vec3 aColor;
  ${shade(look)}
  vec4 at(sampler2D t, float i) { return texture2D(t, vec2((i + 0.5) / ${STEPS.toFixed(1)}, (aRow + 0.5) / float(textureSize(t, 0).y))); }
  void main() {
    float age = fract(uClock / aLife + aSeed * 13.0);
    float f = min(age * aLife * aSpeed / uStepLen, ${(STEPS - 1.001).toFixed(3)});   // how far along the path, in steps
    float i0 = floor(f), fr = f - i0;
    vec4 a = at(uPathP, i0), b = at(uPathP, i0 + 1.0);
    vec3 p = mix(a.xyz, b.xyz, fr), n = normalize(mix(at(uPathN, i0).xyz, at(uPathN, i0 + 1.0).xyz, fr));
    vec3 t = b.xyz - a.xyz;
    vec3 side = length(t) > 1e-6 ? normalize(cross(n, t)) : vec3(0.0);
    p += side * (hash(aSeed * 9.0) - 0.5) * aWidth + n * 0.003;    // spread across the stream, riding just on the bed
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float g = visible(aSeed, p, n, mv) * uOn[int(aStream + 0.5)]
      * smoothstep(0.0, 0.12, age) * smoothstep(1.0, 0.75, age)    // born and gone softly
      * mix(a.w, b.w, fr)                                          // fades where the path stops moving (it reached its sink or an edge)
      * (1.0 - smoothstep(${(STEPS - 6).toFixed(1)}, ${(STEPS - 1).toFixed(1)}, f));
    gl_PointSize = pointSize(aSeed, g, mv);
    vColor = shade(aColor, n, mv, aSeed, 0.2);                     // moving grains catch a little more light
  }`

const frag = /* glsl */ `
  varying vec3 vColor;
  void main() {
    if (length(gl_PointCoord - 0.5) > 0.5) discard;
    gl_FragColor = vec4(vColor, 1.0);
  }`

// ---------- grains from a mesh ----------
const area = (g: THREE.BufferGeometry) => {
  const p = g.attributes.position, idx = g.index, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  const n = idx ? idx.count : p.count
  let s = 0
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(p, idx ? idx.getX(i) : i); b.fromBufferAttribute(p, idx ? idx.getX(i + 1) : i + 1); c.fromBufferAttribute(p, idx ? idx.getX(i + 2) : i + 2)
    s += b.sub(a).cross(c.sub(a)).length() / 2
  }
  return s
}

// Grains spread evenly over a mesh's surface. Colour runs from palette[0] to palette[1] by a "light" value per grain:
// pass `lum` to drive it (from a texture, height, anything), or get gentle random variation. `keep` thins grains out.
export function grainsFromGeometry(geo: THREE.BufferGeometry, opts: {
  density?: number; count?: number; max?: number
  palette: [THREE.Color, THREE.Color]
  lum?: (p: THREE.Vector3, n: THREE.Vector3) => number
  keep?: (p: THREE.Vector3) => number   // chance (0..1) a grain at p is kept
}): Grains {
  const count = Math.round(Math.min(opts.max ?? 200000, opts.count ?? area(geo) * (opts.density ?? 4000)))
  const pos: number[] = [], nor: number[] = [], col: number[] = []
  const sampler = new MeshSurfaceSampler(new THREE.Mesh(geo)).build(), p = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color()
  for (let i = 0; i < count; i++) {
    sampler.sample(p, n)
    if (opts.keep && Math.random() > opts.keep(p)) continue
    pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z)
    const l = opts.lum ? opts.lum(p, n) : 0.35 + Math.random() * 0.4
    c.copy(opts.palette[0]).lerp(opts.palette[1], THREE.MathUtils.clamp(l, 0, 1))
    col.push(c.r, c.g, c.b)
  }
  return { position: new Float32Array(pos), normal: new Float32Array(nor), color: new Float32Array(col) }
}

// ---------- tracing streams across the surface ----------
// A spatial hash over the surface's grains, to snap a point back onto the surface (the local average of nearby grains).
function surfaceSnapper(g: Grains) {
  const n = g.position.length / 3, box = new THREE.Box3(), v = new THREE.Vector3()
  for (let i = 0; i < n; i++) box.expandByPoint(v.fromArray(g.position, i * 3))
  let h = (3 * box.getSize(v).length()) / Math.sqrt(n)
  const key = (x: number, y: number, z: number) => (Math.floor(x / h) * 73856093) ^ (Math.floor(y / h) * 19349663) ^ (Math.floor(z / h) * 83492791)
  let cells = new Map<number, number[]>()
  const index = () => {
    cells = new Map()
    for (let i = 0; i < n; i++) {
      const k = key(g.position[i * 3], g.position[i * 3 + 1], g.position[i * 3 + 2])
      const c = cells.get(k); if (c) c.push(i); else cells.set(k, [i])
    }
  }
  // measure the real grain spacing (a rough guess from the overall size is far too coarse for thin shapes like tubes),
  // then use about three spacings as the snapping radius
  index()
  let sum = 0, found = 0
  for (let t = 0; t < 300; t++) {
    const i = Math.floor(Math.random() * n), x = g.position[i * 3], y = g.position[i * 3 + 1], z = g.position[i * 3 + 2]
    let best = Infinity
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      for (const j of cells.get(key(x + dx * h, y + dy * h, z + dz * h)) ?? []) {
        if (j === i) continue
        const d = (g.position[j * 3] - x) ** 2 + (g.position[j * 3 + 1] - y) ** 2 + (g.position[j * 3 + 2] - z) ** 2
        if (d < best) best = d
      }
    }
    if (best < Infinity) { sum += Math.sqrt(best); found++ }
  }
  if (found) { h = (3 * sum) / found; index() }
  const snap = (p: THREE.Vector3, outP: THREE.Vector3, outN: THREE.Vector3) => {
    outP.set(0, 0, 0); outN.set(0, 0, 0)
    let wsum = 0
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      const c = cells.get(key(p.x + dx * h, p.y + dy * h, p.z + dz * h))
      if (!c) continue
      for (const i of c) {
        const x = g.position[i * 3] - p.x, y = g.position[i * 3 + 1] - p.y, z = g.position[i * 3 + 2] - p.z, d = Math.sqrt(x * x + y * y + z * z)
        if (d >= h) continue
        const w = 1 - d / h
        outP.x += g.position[i * 3] * w; outP.y += g.position[i * 3 + 1] * w; outP.z += g.position[i * 3 + 2] * w
        outN.x += g.normal[i * 3] * w; outN.y += g.normal[i * 3 + 1] * w; outN.z += g.normal[i * 3 + 2] * w
        wsum += w
      }
    }
    if (wsum === 0) return false
    outP.multiplyScalar(1 / wsum); outN.normalize()
    return true
  }
  return { snap, step: h * 0.6 }
}

function pathTracer(g: Grains, STEPS: number) {
  const { snap, step } = surfaceSnapper(g)
  const n = g.position.length / 3
  const p = new THREE.Vector3(), q = new THREE.Vector3(), nn = new THREE.Vector3(), d = new THREE.Vector3(), sp = new THREE.Vector3(), sn = new THREE.Vector3()
  // a grain index to emit from: near `from` if given, else anywhere
  const pick = (from?: { at: THREE.Vector3; radius: number }) => {
    if (!from) return Math.floor(Math.random() * n)
    const r2 = from.radius * from.radius
    for (let tries = 0; tries < 4000; tries++) {
      const i = Math.floor(Math.random() * n)
      const x = g.position[i * 3] - from.at.x, y = g.position[i * 3 + 1] - from.at.y, z = g.position[i * 3 + 2] - from.at.z
      if (x * x + y * y + z * z < r2) return i
    }
    let best = 0, bd = Infinity   // nothing that close: the nearest grain
    for (let i = 0; i < n; i++) {
      const x = g.position[i * 3] - from.at.x, y = g.position[i * 3 + 1] - from.at.y, z = g.position[i * 3 + 2] - from.at.z, dd = x * x + y * y + z * z
      if (dd < bd) { bd = dd; best = i }
    }
    return best
  }
  // trace one emitter's path into rows of P and N
  const trace = (P: Float32Array, N: Float32Array, row: number, origin: number, targets: THREE.Vector3[]) => {
    p.fromArray(g.position, origin * 3); nn.fromArray(g.normal, origin * 3)
    let moving = 1, ti = 0
    for (let s = 0; s < STEPS; s++) {
      const o = (row * STEPS + s) * 4
      P[o] = p.x; P[o + 1] = p.y; P[o + 2] = p.z; P[o + 3] = moving
      N[o] = nn.x; N[o + 1] = nn.y; N[o + 2] = nn.z
      if (!moving) continue
      while (ti < targets.length - 1 && p.distanceTo(targets[ti]) < step * 2) ti++   // waypoint reached: on to the next
      const target = targets[ti]
      if (ti === targets.length - 1 && p.distanceTo(target) < step) { moving = 0; continue }
      // toward the target, within the surface's plane, then back onto the surface
      d.copy(target).sub(p)
      d.addScaledVector(nn, -d.dot(nn))
      if (d.length() < 1e-5) { moving = 0; continue }
      q.copy(p).addScaledVector(d.normalize(), step)
      if (!snap(q, sp, sn) || sp.distanceTo(p) < step * 0.2) { moving = 0; continue }   // off the edge, or stuck
      p.copy(sp); nn.copy(sn)
    }
  }
  return { pick, trace, step }
}

// ---------- the surface ----------
export function sandSurface(grains: Grains, look: Look, opts: SurfaceOpts = {}) {
  const shared = {
    uShow: { value: 0 }, uClock: { value: 0 }, uPR: { value: 1 }, uSize: { value: opts.grain ?? look.grain },
    uFadeY: { value: opts.fadeBelow?.y ?? 0 }, uFadeSoft: { value: opts.fadeBelow?.soft ?? 0 },
    uFlare: { value: 0 }, uFlareColor: { value: new THREE.Color(1, 0.85, 0.5) },
  }
  const grain = opts.grain ?? look.grain
  const object = new THREE.Group()
  const disposables: Array<{ dispose(): void }> = []

  // the bed: every grain of the surface, still, shimmering
  if (opts.bed !== false) {
    const n = grains.position.length / 3, rand = new Float32Array(n)
    for (let i = 0; i < n; i++) rand[i] = Math.random()
    const bed = new THREE.BufferGeometry()
    bed.setAttribute('position', new THREE.BufferAttribute(grains.position, 3)); bed.setAttribute('aNormal', new THREE.BufferAttribute(grains.normal, 3))
    bed.setAttribute('aColor', new THREE.BufferAttribute(grains.color, 3)); bed.setAttribute('aRand', new THREE.BufferAttribute(rand, 1))
    const mat = new THREE.ShaderMaterial({ uniforms: { ...shared, uBreathe: { value: opts.breathe ?? 0.0025 } }, vertexShader: bedVert(look), fragmentShader: frag })
    const pts = new THREE.Points(bed, mat)
    pts.frustumCulled = false
    object.add(pts)
    disposables.push(bed, mat)
  }

  // the streams: grains riding traced paths
  const streams = (opts.streams ?? []).slice(0, MAX_STREAMS)
  const STEPS = opts.steps ?? 48
  const on = new Array<number>(MAX_STREAMS).fill(0), onTarget = new Array<number>(MAX_STREAMS).fill(0)
  streams.forEach((st, i) => { on[i] = onTarget[i] = st.on ?? 1 })
  let retrace: ((i: number, from: { at: THREE.Vector3; radius: number }, sink: THREE.Vector3, via?: THREE.Vector3[]) => void) | null = null
  if (streams.length) {
    const tracer = pathTracer(grains, STEPS)
    const rows = streams.reduce((s, st) => s + st.emitters, 0)
    const P = new Float32Array(rows * STEPS * 4), N = new Float32Array(rows * STEPS * 4)
    const rowStart: number[] = []
    let total = 0, r = 0
    for (const st of streams) total += st.emitters * (st.perEmitter ?? 4)
    const row = new Float32Array(total), stream = new Float32Array(total), seed = new Float32Array(total), speed = new Float32Array(total)
    const life = new Float32Array(total), width = new Float32Array(total), pos = new Float32Array(total * 3), color = new Float32Array(total * 3)
    const tmp = new THREE.Color()
    let k = 0
    streams.forEach((st, si) => {
      rowStart.push(r)
      const per = st.perEmitter ?? 4, [l0, l1] = st.life ?? [2, 4], targets = [...(st.via ?? []), st.sink]
      for (let e = 0; e < st.emitters; e++, r++) {
        const o = tracer.pick(st.from)
        tracer.trace(P, N, r, o, targets)
        for (let j = 0; j < per; j++, k++) {
          row[k] = r; stream[k] = si; seed[k] = Math.random(); speed[k] = (st.speed ?? 0.05) * (0.8 + Math.random() * 0.4)
          life[k] = l0 + Math.random() * (l1 - l0); width[k] = st.width ?? 0.012
          pos.set([grains.position[o * 3], grains.position[o * 3 + 1], grains.position[o * 3 + 2]], k * 3)
          if (st.color) tmp.copy(st.color[0]).lerp(st.color[1], Math.random()).toArray(color, k * 3)
          else color.set([grains.color[o * 3] * 1.1, grains.color[o * 3 + 1] * 1.1, grains.color[o * 3 + 2] * 1.1], k * 3)
        }
      }
    })
    const tex = (data: Float32Array) => {
      const t = new THREE.DataTexture(data, STEPS, rows, THREE.RGBAFormat, THREE.FloatType)
      t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true
      return t
    }
    const pathP = tex(P), pathN = tex(N)
    const sg = new THREE.BufferGeometry()
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3))   // three needs one; the shader reads the path
    sg.setAttribute('aRow', new THREE.BufferAttribute(row, 1)); sg.setAttribute('aStream', new THREE.BufferAttribute(stream, 1))
    sg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1)); sg.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1))
    sg.setAttribute('aLife', new THREE.BufferAttribute(life, 1)); sg.setAttribute('aWidth', new THREE.BufferAttribute(width, 1))
    sg.setAttribute('aColor', new THREE.BufferAttribute(color, 3))
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...shared, uPathP: { value: pathP }, uPathN: { value: pathN }, uStepLen: { value: tracer.step }, uOn: { value: on } },
      vertexShader: streamVert(look, STEPS), fragmentShader: frag,
    })
    const pts = new THREE.Points(sg, mat)
    pts.frustumCulled = false
    object.add(pts)
    disposables.push(sg, mat, pathP, pathN)
    // re-trace one stream from a new spot toward a new sink (its grains keep their colours and timing)
    retrace = (i, from, sink, via) => {
      const st = streams[i], targets = [...(via ?? []), sink]
      for (let e = 0; e < st.emitters; e++) tracer.trace(P, N, rowStart[i] + e, tracer.pick(from), targets)
      pathP.needsUpdate = true; pathN.needsUpdate = true
    }
  }

  const fade = opts.fadeSeconds ?? 1.5
  let target = 0, replaying = false
  const speed = () => 1 / fade
  return {
    object,
    // per frame: the clock, the frame's dt, the scene's size scale (canvas height / 900) and pixel ratio
    update(clock: number, dt: number, sizeScale: number, pr: number) {
      shared.uClock.value = clock; shared.uSize.value = grain * sizeScale; shared.uPR.value = pr
      const d = target - shared.uShow.value
      shared.uShow.value += Math.sign(d) * Math.min(Math.abs(d), dt * speed())
      if (replaying && shared.uShow.value === 0) { replaying = false; target = 1 }
      for (let i = 0; i < streams.length; i++) on[i] += (onTarget[i] - on[i]) * Math.min(1, dt * 3)   // streams crossfade
      shared.uFlare.value = Math.max(0, shared.uFlare.value - dt * 1.8)
    },
    // fade in (true), out (false), or to a partial level: 0.3 shows a sparse outline of grains
    show(on: boolean | number) { target = typeof on === 'number' ? on : on ? 1 : 0; replaying = false },
    get shown() { return target > 0 },
    replay() { if (target === 1) { target = 0; replaying = true } },
    // turn a stream up or down (0..1); `now` skips the crossfade
    setStream(i: number, v: number, now = false) { onTarget[i] = v; if (now) on[i] = v },
    retrace(i: number, from: { at: THREE.Vector3; radius: number }, sink: THREE.Vector3, via?: THREE.Vector3[]) { retrace?.(i, from, sink, via) },
    // a subset of grains fire, like neurons, then settle
    flare(color: THREE.Color, amount = 1) { shared.uFlareColor.value.copy(color); shared.uFlare.value = Math.max(shared.uFlare.value, amount) },
    dispose() { disposables.forEach((d) => d.dispose()) },
  }
}
export type SandSurface = ReturnType<typeof sandSurface>
