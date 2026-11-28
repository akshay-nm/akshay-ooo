// The hologram avatar (head and neck) as a metal-sand sculpture: it fades in grain by grain; some of its grains slide over its
// surface like sand slipping down a dune (never leaving the shape) while the rest shimmer, and the camera sways around it. Same look as the canyon: raking sun, glints, one grain size for everything.
// The grains come from /lab-private/avatar.json (exported from the hologram experiment; gitignored, it's a face).
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import type { Look } from './emitters'

const BG = new THREE.Color('#07090F')
// a shorter forehead: everything above the brow line (y in the exported data; the chin is at 0.98) is squashed to this
const BROW_Y = 1.465, ABOVE_BROW = 0.82
// sliding grains run across the surface toward a sink, like water toward the lowest point. Two sinks, half the
// sliding grains each. Head coordinates: y 0 is the base of the neck, the crown is about 1.0 up, +z is the face.
const SINKS = [
  new THREE.Vector3(0, -1.6, 0.4),    // A: below and in front -> down the face and neck
  new THREE.Vector3(0, 2.2, -1.2),    // B: above and behind -> up and back over the crown
]
const WOBBLE = 0.2   // how much each grain strays from the common direction
const LOOK: Look = { light: new THREE.Vector3(-0.6, 0.5, 0.7), fogColor: new THREE.Color(0.06, 0.045, 0.035), fogNear: 4, fogFar: 12, grain: 3.2, maxPx: 2.4 }

const vert = /* glsl */ `
  uniform float uShow, uClock, uPR, uSize, uWobble;
  uniform vec3 uSinkA, uSinkB;
  attribute vec3 aNormal;
  attribute float aLum, aKind, aRand;
  varying vec3 vColor;
  float hash(float n) { return fract(sin(n) * 43758.5453); }
  void main() {
    vec3 p = position;
    // fade in (and out): each grain appears at its own moment as uShow goes 0 -> 1, in place
    float th = hash(aRand * 61.0) * 0.7, show = smoothstep(th, th + 0.3, uShow) * smoothstep(0.0, 0.12, position.y);   // the neck fades out at its base
    p += aNormal * sin(uClock * 1.3 + aRand * 40.0) * 0.0025;   // breathing: a hair's width along the surface, and back

    // flowing grains slide across the surface toward the sink, with a little wobble, kept in the surface's own plane
    // and bent back onto the curve as they go. Each fades in, slides a few centimetres, fades out and starts again.
    float grain = show, lift = 0.0;
    if (hash(aRand * 31.0) > 0.6) {
      vec3 nn = normalize(aNormal);
      vec3 sink = hash(aRand * 73.0) < 0.5 ? uSinkA : uSinkB;      // each sliding grain belongs to one sink
      vec3 g = normalize(sink - position) + uWobble * vec3(sin(position.y * 6.0 + uClock * 0.3), sin(position.z * 6.0 + 1.3 + uClock * 0.15), sin(position.x * 6.0 + uClock * 0.2 + 2.1));
      vec3 dir = g - nn * dot(g, nn);
      float dl = length(dir);
      dir = dl > 1e-4 ? dir / dl : vec3(1.0, 0.0, 0.0);
      float life = mix(1.5, 3.5, hash(aRand * 17.0)), age = fract(uClock / life + aRand * 9.0);
      // shorter slides keep grains on tight curves (ears, nose, chin); near the cropped bottom they stop sliding,
      // so nothing runs off the edge of the bust into empty space
      float d = age * mix(0.02, 0.06, hash(aRand * 41.0)) * smoothstep(0.12, 0.4, position.y);
      p += dir * d - nn * d * d * 1.5;
      grain *= smoothstep(0.0, 0.15, age) * smoothstep(1.0, 0.75, age);
      lift = 0.15;                                               // moving grains catch a little more light
    }

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    // grains on the far side face away from the camera: hide them, fading softly at the silhouette
    grain *= smoothstep(-0.05, 0.2, dot(normalize(normalMatrix * aNormal), normalize(-mv.xyz)));
    gl_PointSize = min(uSize * uPR * mix(0.6, 1.4, pow(hash(aRand * 3.3), 2.0)) * grain / max(-mv.z, 0.1), ${LOOK.maxPx.toFixed(1)} * uPR);

    // metals: the photo's light and dark become dark copper to bright gold on the skin
    vec3 base =
      aKind < 0.5 ? mix(vec3(0.36, 0.17, 0.07), vec3(1.0, 0.78, 0.38), smoothstep(0.08, 0.75, aLum)) :
      aKind < 1.5 ? vec3(0.6, 0.3, 0.14) :
      aKind < 2.5 ? vec3(0.3, 0.17, 0.08) :
      vec3(0.9, 0.76, 0.5);   // kinds: 0 skin, 1 overshirt, 2 hair, 3 tee
    base *= mix(0.85, 1.1, hash(aRand * 7.1));

    vec3 vl = normalize(mat3(viewMatrix) * normalize(vec3(${LOOK.light.toArray().map((c) => c.toFixed(2)).join(', ')})));
    vec3 vn = normalize(normalMatrix * aNormal), v = normalize(-mv.xyz);
    float diff = max(dot(vn, vl), 0.0);
    // shimmer: each grain's facet tilts slowly, so glints come and go across the surface
    float a = uClock * mix(0.25, 0.7, hash(aRand * 5.3)) + aRand * 40.0;
    vec3 jit = vec3(hash(aRand * 11.0), hash(aRand * 19.0), hash(aRand * 23.0)) - 0.5;
    vec3 facet = normalize(vn + 0.9 * vec3(jit.x * cos(a) - jit.z * sin(a), jit.y * cos(a * 0.7), jit.x * sin(a) + jit.z * cos(a)));
    float glint = pow(max(dot(facet, normalize(vl + v)), 0.0), 90.0);
    float flicker = 0.92 + 0.08 * sin(uClock * mix(0.6, 1.6, hash(aRand * 2.7)) + aRand * 60.0);
    vec3 col = base * (0.12 + 1.5 * diff) * flicker * (1.0 + lift) + vec3(1.0, 0.86, 0.6) * glint * 2.0;
    vColor = mix(col, vec3(${LOOK.fogColor.toArray().map((c) => c.toFixed(3)).join(', ')}), smoothstep(${LOOK.fogNear.toFixed(1)}, ${LOOK.fogFar.toFixed(1)}, -mv.z));
  }`
const frag = /* glsl */ `
  varying vec3 vColor;
  void main() {
    if (length(gl_PointCoord - 0.5) > 0.5) discard;
    gl_FragColor = vec4(vColor, 1.0);
  }`

function buildGrains(data: number[]) {
  // head and neck only: keep skin and hair, drop the clothes (kinds 1 overshirt, 3 tee)
  const keep: number[] = []
  for (let i = 0; i < data.length; i += 8) if (data[i + 7] === 0 || data[i + 7] === 2) keep.push(i)
  for (const o of keep) {
    if (data[o + 1] <= BROW_Y) continue
    data[o + 1] = BROW_Y + (data[o + 1] - BROW_Y) * ABOVE_BROW
    // squashing a surface tilts its normal the other way: scale ny by 1/k, renormalise
    const nx = data[o + 3], ny = data[o + 4] / ABOVE_BROW, nz = data[o + 5], l = Math.hypot(nx, ny, nz) || 1
    data[o + 3] = nx / l; data[o + 4] = ny / l; data[o + 5] = nz / l
  }
  const n = keep.length, total = n
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), lum = new Float32Array(total), kind = new Float32Array(total), rand = new Float32Array(total)
  let minY = Infinity
  for (const o of keep) minY = Math.min(minY, data[o + 1])
  for (let i = 0; i < n; i++) {
    const o = keep[i], x = data[o], y = data[o + 1] - minY, z = data[o + 2]
    pos.set([x, y, z], i * 3); nor.set([data[o + 3], data[o + 4], data[o + 5]], i * 3)
    lum[i] = data[o + 6]; kind[i] = data[o + 7]; rand[i] = Math.random()
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aNormal', new THREE.BufferAttribute(nor, 3))
  g.setAttribute('aLum', new THREE.BufferAttribute(lum, 1)); g.setAttribute('aKind', new THREE.BufferAttribute(kind, 1))
  g.setAttribute('aRand', new THREE.BufferAttribute(rand, 1))
  return g
}

export function mountAvatar(canvas: HTMLCanvasElement, onError: (msg: string) => void) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  const scene = new THREE.Scene()
  scene.background = BG
  const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 40)
  const uniforms = { uSinkA: { value: SINKS[0].clone() }, uSinkB: { value: SINKS[1].clone() }, uWobble: { value: WOBBLE }, uShow: { value: 0 }, uClock: { value: 0 }, uPR: { value: renderer.getPixelRatio() }, uSize: { value: LOOK.grain } }
  let points: THREE.Points | null = null

  fetch('/lab-private/avatar.json')
    .then((r) => { if (!r.ok) throw new Error(`avatar data missing (${r.status}): export it from the hologram experiment`); return r.json() })
    .then((data: number[]) => {
      const grains = buildGrains(data)
      points = new THREE.Points(grains, new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag }))
      points.frustumCulled = false
      scene.add(points)
      showTarget = 1
    })
    .catch((e: Error) => onError(e.message))

  const composer = new EffectComposer(renderer)
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.35, 0.4, 0.82)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())

  let sizeScale = 1
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight
    renderer.setSize(w, h, false); composer.setSize(w, h); bloom.resolution.set(w, h)
    camera.aspect = w / h; camera.updateProjectionMatrix()
    sizeScale = h / 900; uniforms.uSize.value = LOOK.grain * sizeScale
  }
  resize()
  addEventListener('resize', resize)
  const pointer = new THREE.Vector2()
  const onMove = (e: PointerEvent) => pointer.set(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5)
  addEventListener('pointermove', onMove)

  const clock = new THREE.Clock(), target = new THREE.Vector3(0, 0.6, 0)
  let showTarget = 0, replaying = false, raf = 0, last = 0
  const frame = () => {
    raf = requestAnimationFrame(frame)
    const now = clock.getElapsedTime()
    const dt = Math.min(0.05, now - last); last = now
    uniforms.uClock.value = now
    // ~1.5 s to fade fully in or out; a replay fades out, then back in
    uniforms.uShow.value = THREE.MathUtils.clamp(uniforms.uShow.value + Math.sign(showTarget - uniforms.uShow.value) * dt / 1.5, 0, 1)
    if (replaying && uniforms.uShow.value === 0) { replaying = false; showTarget = 1 }
    // sway slowly between three-quarter views; the sculpture and the wind stay put
    const a = -0.35 + Math.sin(now * 0.08) * 0.55 + pointer.x * 0.3
    camera.position.set(Math.sin(a) * 2.5, 0.7 - pointer.y * 0.15, Math.cos(a) * 2.5)
    camera.lookAt(target)
    composer.render()
  }
  frame()

  return {
    replay() { if (showTarget === 1) { showTarget = 0; replaying = true } },
    // steer the flow: where each half of the grains runs to (0 = A, 1 = B; head coordinates, see SINKS)
    setSink(i: 0 | 1, x: number, y: number, z: number) { (i === 0 ? uniforms.uSinkA : uniforms.uSinkB).value.set(x, y, z) },
    dispose() {
      cancelAnimationFrame(raf)
      removeEventListener('resize', resize); removeEventListener('pointermove', onMove)
      points?.geometry.dispose(); (points?.material as THREE.Material | undefined)?.dispose()
      composer.dispose(); renderer.dispose()
    },
  }
}
