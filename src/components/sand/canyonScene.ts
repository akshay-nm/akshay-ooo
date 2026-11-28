// A canyon of metal sand: a river-carved valley with terraced cliffs and buttes, every surface made of bronze and gold grains.
// The terrain is computed once on the CPU (a height grid) and drawn as static grains. Everything that moves is an emitter
// layer (see emitters.ts): sand sifting down the cliffs, a river of gold grains (with event pulses), and haze drifting low.
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { emitterLayer, type Look, type Source } from './emitters'

const BG = new THREE.Color('#07090F')
const H = 2.4      // rim height
const STEP = 0.3   // one stratum
const X0 = -9, X1 = 9, Z0 = -18, Z1 = 5
const GROUND = 32000    // few, big grains for the land; the river gets the detail
// the land grows out of the sand on load; the ground shader and every emitter share this timing
const GROW = { delay: 0.3, base: 1.4, perUnit: 2.2 / H }
const LOOK: Look = { light: new THREE.Vector3(-0.75, 0.4, -0.25), fogColor: new THREE.Color(0.1, 0.07, 0.045), fogNear: 6, fogFar: 24, grain: 21.5, maxPx: 8 }

// ---------- terrain ----------
const riverX = (z: number) => 1.1 * Math.sin(z * 0.32) + 0.45 * Math.sin(z * 0.85 + 1.3)

const hash2 = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }
const vnoise = (x: number, y: number) => {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf)
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
const fbm = (x: number, y: number) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < 4; i++) { s += a * vnoise(x * f, y * f); f *= 2.1; a *= 0.5 } return s }
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t) }

// buttes stand in the wide bends of the valley, clear of the river
const BUTTES = [
  { z: -2.5, side: -1, d: 2.0, r: 0.75, h: 0.7 },
  { z: -5.5, side: 1, d: 2.3, r: 1.0, h: 0.85 },
  { z: -9.5, side: -1, d: 2.6, r: 0.9, h: 0.78 },
  { z: -13, side: 1, d: 2.8, r: 1.2, h: 0.9 },
].map((b) => ({ ...b, x: riverX(b.z) + b.side * b.d }))

function height(x: number, z: number) {
  const ragged = (fbm(x * 0.6, z * 0.6) - 0.5) * 1.2
  const d = Math.abs(x - riverX(z)) + ragged
  const width = 3.2 + Math.max(0, -z) * 0.08                      // the valley opens up into the distance
  let h = H * Math.pow(clamp01((d - 0.7) / width), 0.9)
  for (const b of BUTTES) {
    const r = Math.hypot(x - b.x, z - b.z) + (fbm(x * 1.3 + 5, z * 1.3) - 0.5) * 0.5
    const cap = H * b.h * clamp01((b.r - r) / 0.3)                  // sheer sides, flat top
    const talus = H * b.h * 0.35 * clamp01((b.r + 0.9 - r) / 0.9)   // scree apron at the foot
    h = Math.max(h, cap, talus)
  }
  // strata: flat benches and steep risers
  const t = h / STEP, f = t - Math.floor(t)
  h = (Math.floor(t) + smooth(0.55, 1, f)) * STEP
  h += (fbm(x * 3, z * 3) - 0.5) * 0.04
  return Math.max(h, 0)
}

function heightGrid() {
  const GX = 300, GZ = 386, g = new Float32Array(GX * GZ)
  for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) g[j * GX + i] = height(X0 + (i / (GX - 1)) * (X1 - X0), Z0 + (j / (GZ - 1)) * (Z1 - Z0))
  const at = (x: number, z: number) => {
    const fx = clamp01((x - X0) / (X1 - X0)) * (GX - 1), fz = clamp01((z - Z0) / (Z1 - Z0)) * (GZ - 1)
    const i = Math.min(GX - 2, Math.floor(fx)), j = Math.min(GZ - 2, Math.floor(fz)), u = fx - i, v = fz - j
    const a = g[j * GX + i], b = g[j * GX + i + 1], c = g[(j + 1) * GX + i], d = g[(j + 1) * GX + i + 1]
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
  }
  return at
}

// ---------- grains ----------
function buildGrains() {
  const h = heightGrid(), e = 0.03
  const n = GROUND
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), rand = new Float32Array(n), band = new Float32Array(n)
  const cliffs: Source[] = []
  let k = 0
  // ground: sampled so steep faces get as many grains per unit of surface as the benches
  while (k < GROUND) {
    const x = X0 + Math.random() * (X1 - X0), z = Z0 + Math.random() * (Z1 - Z0)
    const gx = (h(x + e, z) - h(x - e, z)) / (2 * e), gz = (h(x, z + e) - h(x, z - e)) / (2 * e)
    const w = Math.sqrt(1 + gx * gx + gz * gz)
    if (Math.random() * 4 > w) continue
    const y = h(x, z), nl = Math.hypot(gx, 1, gz)
    pos.set([x, y, z], k * 3); nor.set([-gx / nl, 1 / nl, -gz / nl], k * 3)
    rand[k] = Math.random(); band[k] = y / STEP
    // a few spots on steep risers become sources of sand sifting down
    const slope = Math.hypot(gx, gz)
    if (slope > 1.5 && cliffs.length < 700 && Math.random() < 0.05) cliffs.push({ p: new THREE.Vector3(x, y, z), dir: new THREE.Vector3(-gx / slope, 0, -gz / slope) })
    k++
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aNormal', new THREE.BufferAttribute(nor, 3))
  g.setAttribute('aRand', new THREE.BufferAttribute(rand, 1)); g.setAttribute('aBand', new THREE.BufferAttribute(band, 1))
  return { ground: g, cliffs }
}

// ---------- the moving parts, as emitters ----------
function emitters(cliffs: Source[]) {
  const riverDir = (z: number) => new THREE.Vector3(1.1 * 0.32 * Math.cos(z * 0.32) + 0.45 * 0.85 * Math.cos(z * 0.85 + 1.3), 0, 1)  // downstream, toward the viewer
  const river: Source[] = Array.from({ length: 400 }, (_, i) => {
    const z = Z0 + ((i + Math.random()) / 400) * (Z1 - Z0), u = (Math.random() - 0.5) * 0.9 * Math.sqrt(Math.random())
    return { p: new THREE.Vector3(riverX(z) + u, 0.025, z), dir: riverDir(z), speed: 1 - 1.6 * u * u }   // fastest mid-channel
  })
  const haze: Source[] = Array.from({ length: 150 }, () => {
    const z = Z0 + Math.random() * (Z1 - Z0)
    return { p: new THREE.Vector3(riverX(z) + (Math.random() - 0.5) * 3.5, 0.08 + Math.random() * 0.7, z), dir: new THREE.Vector3(0, 0.05, 1) }
  })
  return [
    emitterLayer({
      sources: river, perSource: 100, life: [1.2, 3], speed: [0.25, 0.42], drift: 0.18, meander: 0.035, jitter: 0.12,
      fade: [0.18, 0.35], color: [new THREE.Color(0.7, 0.56, 0.29), new THREE.Color(0.98, 0.8, 0.42)], brightness: 0.8, youth: 0.35,
      pulse: { axis: new THREE.Vector3(0, 0, 1), speed: 0.9, wavelength: 0.4, strength: 0.8 },        // events, carried downstream
      grow: GROW,
    }, LOOK),
    emitterLayer({
      sources: cliffs, perSource: 3, life: [0.7, 1.1], speed: [0.08, 0.16], gravity: 0.55, jitter: 0.04,
      fade: [0.1, 0.3], color: [new THREE.Color(0.55, 0.32, 0.14), new THREE.Color(0.95, 0.72, 0.36)], brightness: 0.9,
      grow: GROW,
    }, LOOK),
    emitterLayer({
      sources: haze, perSource: 25, life: [6, 12], speed: [0.08, 0.16], drift: 0.6, meander: 0.12,
      fade: [0.3, 0.4], color: [new THREE.Color(0.8, 0.62, 0.36), new THREE.Color(0.95, 0.78, 0.45)], brightness: 0.45,
      grow: GROW,
    }, LOOK),
  ]
}

// ---------- the ground ----------
const vert = /* glsl */ `
  uniform float uTime, uPR, uSize;
  attribute float aRand, aBand;
  attribute vec3 aNormal;
  varying vec3 vColor;
  float hash(float n) { return fract(sin(n) * 43758.5453); }
  void main() {
    vec3 p = position, n = aNormal;
    float size = mix(0.6, 1.4, pow(hash(aRand * 3.3), 2.0));
    // strata: each band its own metal, with a thin dark seam where layers meet
    float bi = floor(aBand), f = fract(aBand), hb = hash(bi * 7.13 + 1.0);
    vec3 strata = hb < 0.25 ? vec3(0.42, 0.2, 0.09) : hb < 0.55 ? vec3(0.66, 0.4, 0.18) : hb < 0.85 ? vec3(0.93, 0.7, 0.34) : vec3(0.8, 0.62, 0.44);
    vec3 base = strata * mix(0.85, 1.1, hash(aRand * 7.1)) * (1.0 - 0.35 * smoothstep(0.92, 1.0, f));

    // on load the land grows up out of a flat plain of sand: everything starts rising together,
    // taller ground keeps rising for longer, and every grain eases to a stop at its height
    float k = clamp((uTime - ${GROW.delay.toFixed(2)} - aRand * 0.25) / (${GROW.base.toFixed(2)} + position.y * ${GROW.perUnit.toFixed(4)}), 0.0, 1.0);
    p.y *= 1.0 - pow(1.0 - k, 3.0);

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = min(uSize * uPR * size / max(-mv.z, 0.1), ${LOOK.maxPx.toFixed(1)} * uPR);   // same grain as every emitter

    // a low sun from the far left rakes across the terraces
    vec3 vl = normalize(mat3(viewMatrix) * normalize(vec3(-0.75, 0.4, -0.25)));   // same sun as LOOK
    vec3 vn = normalize(normalMatrix * n), v = normalize(-mv.xyz);
    float diff = max(dot(vn, vl), 0.0);
    vec3 facet = normalize(vn + 0.9 * (vec3(hash(aRand * 11.0), hash(aRand * 19.0), hash(aRand * 23.0)) - 0.5));
    float glint = pow(max(dot(facet, normalize(vl + v)), 0.0), 90.0);
    vec3 col = base * (0.1 + 1.5 * diff) + vec3(1.0, 0.86, 0.6) * glint * 2.0;
    // distance: the far valley dissolves into warm haze
    vColor = mix(col, vec3(0.1, 0.07, 0.045), smoothstep(6.0, 24.0, -mv.z));   // same haze as LOOK
  }`

const frag = /* glsl */ `
  varying vec3 vColor;
  void main() {
    if (length(gl_PointCoord - 0.5) > 0.5) discard;
    gl_FragColor = vec4(vColor, 1.0);
  }`

export function mountCanyon(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  const scene = new THREE.Scene()
  scene.background = BG
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80)

  const uniforms = { uTime: { value: 0 }, uPR: { value: renderer.getPixelRatio() }, uSize: { value: LOOK.grain } }
  const { ground, cliffs } = buildGrains()
  const grains = new THREE.Points(ground, new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag }))
  grains.frustumCulled = false
  const layers = emitters(cliffs)
  scene.add(grains, ...layers.map((l) => l.points))
  let sizeScale = 1

  const composer = new EffectComposer(renderer)
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.4, 0.4, 0.8)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())

  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight
    renderer.setSize(w, h, false); composer.setSize(w, h); bloom.resolution.set(w, h)
    camera.aspect = w / h; camera.updateProjectionMatrix()
    sizeScale = h / 900
    uniforms.uSize.value = LOOK.grain * sizeScale
  }
  resize()
  addEventListener('resize', resize)

  const pointer = new THREE.Vector2()
  const onMove = (e: PointerEvent) => pointer.set(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5)
  addEventListener('pointermove', onMove)

  // low on the valley floor, looking downstream into the distance
  const eye = new THREE.Vector3(riverX(4.2) + 0.5, 1.7, 4.2), target = new THREE.Vector3(riverX(-6), 0.55, -6)
  const clock = new THREE.Clock()
  let start = 0, raf = 0
  const frame = () => {
    raf = requestAnimationFrame(frame)
    const now = clock.getElapsedTime()
    uniforms.uTime.value = now - start
    layers.forEach((l) => l.update(now, sizeScale, renderer.getPixelRatio(), now - start))
    camera.position.set(eye.x + Math.sin(now * 0.03) * 0.15 + pointer.x * 0.15, eye.y - pointer.y * 0.08, eye.z)
    camera.lookAt(target)
    composer.render()
  }
  frame()

  return {
    replay() { start = clock.getElapsedTime() },
    dispose() {
      cancelAnimationFrame(raf)
      removeEventListener('resize', resize); removeEventListener('pointermove', onMove)
      grains.geometry.dispose(); (grains.material as THREE.Material).dispose(); layers.forEach((l) => l.dispose()); composer.dispose(); renderer.dispose()
    },
  }
}
