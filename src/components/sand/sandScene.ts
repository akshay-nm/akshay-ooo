// Metal sand: a dune of bronze and gold grains that wind pours into moulds, one per bounded context.
// Everything obeys sand: it falls, piles, flows along raked grooves and settles. Nothing floats.
// The whole choreography is analytic in the vertex shader, driven by one story clock; only the rake trail is simulated.
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'

const BG = new THREE.Color('#07090F')
const CASTS = [
  { name: 'Billing', x: -3.1, z: -0.5, w: 1.0, h: 0.75, d: 0.9 },
  { name: 'Accounts', x: -0.9, z: -2.3, w: 0.9, h: 1.05, d: 0.9 },
  { name: 'Jobs', x: 1.7, z: -0.9, w: 0.95, h: 0.65, d: 1.0 },
  { name: 'Notifications', x: 3.7, z: -2.7, w: 0.85, h: 0.9, d: 0.85 },
  { name: 'Files', x: 0.1, z: 0.9, w: 0.8, h: 0.55, d: 0.8 },
] as const
const PATHS: Array<[number, number]> = [[0, 1], [1, 2], [0, 4], [4, 2], [2, 3], [1, 3], [0, 2]]
const T = { plan: 0.8, mould: 2.2, pour: 3.4, lift: 7.6, live: 8.6, crumble: 16, smooth: 18.8, loop: 21.5 } // story beats, seconds; it loops
const FIELD = { x0: -7.5, z0: -5, w: 15, d: 9 }                       // the rake trail texture covers this patch of floor
const PACKETS = 8

// the same dune as the shader, minus the moving ripples: used to sit casts on the sand
const dune = (x: number, z: number) => 0.06 * Math.sin(x * 0.7 + z * 0.4) + 0.04 * Math.sin(x * 1.3 - z * 0.9 + 1.7)

const GLSL_DUNE = /* glsl */ `
  uniform float uClock;
  float dune(vec2 p) {
    return 0.06 * sin(p.x * 0.7 + p.y * 0.4) + 0.04 * sin(p.x * 1.3 - p.y * 0.9 + 1.7)
      + 0.005 * sin(dot(p, vec2(0.8, 0.6)) * 11.0 - uClock * 0.12);   // wind ripples, barely travelling
  }`

const vert = /* glsl */ `
  ${GLSL_DUNE}
  uniform float uTime, uPR, uSize, uCrumble, uSmooth;
  uniform sampler2D uRake; uniform vec4 uField; uniform vec2 uTexel;
  uniform vec4 uPackets[${PACKETS}];
  uniform float uFlare[5];
  attribute float aKind, aRand;
  attribute vec3 aTarget, aPile, aNormal;
  attribute vec2 aLat;
  varying vec3 vColor;
  float hash(float n) { return fract(sin(n) * 43758.5453); }
  float rake(vec2 xz) { return texture2D(uRake, (xz - uField.xy) / uField.zw).r; }
  vec3 duneNormal(vec2 xz) {
    float e = 0.04;
    return normalize(vec3(dune(xz - vec2(e, 0.0)) - dune(xz + vec2(e, 0.0)), 2.0 * e, dune(xz - vec2(0.0, e)) - dune(xz + vec2(0.0, e))));
  }
  void main() {
    vec3 p, n = vec3(0.0, 1.0, 0.0);
    float glow = 0.0, flight = 0.0, size = mix(0.6, 1.5, pow(hash(aRand * 3.3), 2.0));
    if (aKind < 1.5) {
      // loose sand on the floor: the rake trail pushes grains out of the trench into ridges, then they settle back
      vec2 xz = position.xz;
      vec2 st = uTexel * uField.zw;
      vec2 grad = vec2(rake(xz + vec2(st.x, 0.0)) - rake(xz - vec2(st.x, 0.0)), rake(xz + vec2(0.0, st.y)) - rake(xz - vec2(0.0, st.y))) / (2.0 * st);
      float r = rake(xz);
      xz -= grad * 0.05;                                   // pushed out of the trench, heaped at its edges
      p = vec3(xz.x, dune(xz) - r * 0.05, xz.y);
      n = normalize(duneNormal(xz) - vec3(grad.x, 0.0, grad.y) * 0.08);
      if (aKind > 0.5) {
        // a groove grain: raked into three furrows once the plan reaches it
        float path = aTarget.x, s = aTarget.y, u = aTarget.z;
        float prog = clamp((uTime - ${T.plan.toFixed(1)} - path * 0.17) / 1.3, 0.0, 1.0);
        float raked = (1.0 - smoothstep(prog - 0.06, prog, s)) * (1.0 - uSmooth);
        float w = 6.2831 / 0.105;
        p.y += raked * (0.016 * cos(u * w) - 0.012);
        n = normalize(n + raked * 0.016 * w * sin(u * w) * vec3(aLat.x, 0.0, aLat.y));
        // events: grains hop along the groove as a packet passes, leaving a short glowing wake
        for (int i = 0; i < ${PACKETS}; i++) {
          vec4 pk = uPackets[i];
          if (pk.z <= 0.0 || abs(pk.x - path) > 0.5) continue;
          float d = (s - pk.y) * pk.w;
          float bump = exp(-d * d / 0.0004) * pk.z;
          float wake = d < 0.0 ? exp(d / 0.05) * 0.35 * pk.z : 0.0;
          p.y += bump * 0.03 * (0.4 + aRand) * step(0.3, hash(aRand * 17.0));
          glow += (bump + wake) * raked;
        }
      }
      // fade the edge of the field into the dark instead of a hard rectangle
      size *= 1.0 - smoothstep(0.78, 1.0, length(position.xz / vec2(7.2, 4.6)));
    } else {
      // cast grain: lifted off the dune by the wind, poured into its mould from above, layer by layer
      int ci = int(aLat.x + 0.5);
      float yN = aLat.y;
      vec3 home = aPile;                                              // the mound it was poured from, and returns to
      float launch = ${T.pour.toFixed(1)} + aLat.x * 0.25 + yN * 1.6 + aRand * 0.3;
      float q = clamp((uTime - launch) / 1.3, 0.0, 1.0);
      vec3 spout = vec3(aTarget.x, aTarget.y + 1.25 - yN * 0.35, aTarget.z);   // straight above where it will rest
      if (q <= 0.0) {
        p = home;
      } else if (q < 0.62) {
        float b = q / 0.62;
        vec3 c = mix(home, spout, 0.5) + vec3(sin(aRand * 40.0) * 0.12, 0.45, cos(aRand * 40.0) * 0.12);
        p = mix(mix(home, c, b), mix(c, spout, b), b);
        flight = 1.0;
      } else if (q < 1.0) {
        float f = (q - 0.62) / 0.38;
        p = vec3(mix(spout.x, aTarget.x, f), mix(spout.y, aTarget.y, f * f), mix(spout.z, aTarget.z, f));
        flight = 1.0 - f;
      } else {
        p = aTarget; n = aNormal;
      }
      // crumble: the top lets go first; grains fall (slow, then fast) into a pile at the foot
      float cq = clamp((uCrumble * 1.7 - (1.0 - yN) * 0.55 - aRand * 0.15) / 0.55, 0.0, 1.0);
      if (cq > 0.0) {
        p = vec3(mix(p.x, aPile.x, cq), mix(p.y, aPile.y, cq * cq), mix(p.z, aPile.z, cq));
        n = normalize(mix(n, vec3(0.0, 1.0, 0.0), cq));
        flight = max(flight, cq * (1.0 - cq) * 4.0);
      }
      // a cast flares when an event lands: some grains fire, like neurons
      glow += uFlare[ci] * 0.6 * step(0.65, hash(aRand * 13.7)) * (0.6 + 0.4 * sin(aRand * 90.0 + uClock * 8.0));
    }
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = min(uSize * uPR * size / max(-mv.z, 0.1), 2.6 * uPR);   // near grains stay grains, not blobs

    // metal: each grain between bronze and gold, lit by a low raking light so ripples and furrows read
    vec3 metal = mix(vec3(0.5, 0.27, 0.12), vec3(0.95, 0.7, 0.32), hash(aRand * 7.1));
    vec3 L = normalize(vec3(-0.55, 0.45, 0.35));
    vec3 vn = normalize(normalMatrix * n), vl = normalize(mat3(viewMatrix) * L), v = normalize(-mv.xyz);
    float diff = max(dot(vn, vl), 0.0);
    vec3 facet = normalize(vn + 0.9 * (vec3(hash(aRand * 11.0), hash(aRand * 19.0), hash(aRand * 23.0)) - 0.5));
    float glint = pow(max(dot(facet, normalize(vl + v)), 0.0), 90.0);
    vec3 col = metal * (0.16 + 1.7 * diff) + vec3(1.0, 0.86, 0.6) * glint * 2.5;
    col *= 1.0 + flight * 0.6;                                          // airborne grains catch more light
    col += vec3(1.0, 0.75, 0.35) * glow * 1.1;
    vColor = mix(col, ${'vec3(' + [BG.r, BG.g, BG.b].map((c) => c.toFixed(4)).join(', ') + ')'}, smoothstep(7.0, 15.0, -mv.z));
  }`

const frag = /* glsl */ `
  varying vec3 vColor;
  void main() {
    if (length(gl_PointCoord - 0.5) > 0.5) discard;
    gl_FragColor = vec4(vColor, 1.0);
  }`

// the rake trail: a scalar field that the cursor digs into; it blurs and fades, which reads as sand settling back
const rakeFrag = /* glsl */ `
  uniform sampler2D uPrev; uniform vec2 uTexel, uMouse, uAspect; uniform float uDig;
  varying vec2 vUv;
  void main() {
    float c = texture2D(uPrev, vUv).r;
    float nb = (texture2D(uPrev, vUv + vec2(uTexel.x, 0.0)).r + texture2D(uPrev, vUv - vec2(uTexel.x, 0.0)).r
      + texture2D(uPrev, vUv + vec2(0.0, uTexel.y)).r + texture2D(uPrev, vUv - vec2(0.0, uTexel.y)).r) * 0.25;
    float v = mix(c, nb, 0.08) * 0.993;
    vec2 d = (vUv - uMouse) * uAspect;
    v = min(1.0, v + exp(-dot(d, d) / 0.0015) * uDig);   // a rake about half a unit wide
    gl_FragColor = vec4(v, 0.0, 0.0, 1.0);
  }`

function buildGrains() {
  const kind: number[] = [], pos: number[] = [], rand: number[] = [], target: number[] = [], pile: number[] = [], normal: number[] = [], lat: number[] = []
  const push = (k: number, p: number[], t = [0, 0, 0], pl = [0, 0, 0], n = [0, 1, 0], l = [0, 0]) => {
    kind.push(k); pos.push(...p); rand.push(Math.random()); target.push(...t); pile.push(...pl); normal.push(...n); lat.push(...l)
  }
  const insideCast = (x: number, z: number, m: number) => CASTS.some((c) => Math.abs(x - c.x) < c.w / 2 + m && Math.abs(z - c.z) < c.d / 2 + m)

  // loose floor
  for (let i = 0; i < 230000; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random())
    const x = Math.cos(a) * r * 7.2, z = Math.sin(a) * r * 4.6 - 0.6
    push(0, [x, 0, z])                                   // under the casts too: no holes before they stand
  }
  // grooves: curved paths between casts, three furrows wide
  PATHS.forEach(([a, b], pi) => {
    const A = new THREE.Vector2(CASTS[a].x, CASTS[a].z), B = new THREE.Vector2(CASTS[b].x, CASTS[b].z)
    const mid = A.clone().add(B).multiplyScalar(0.5), dir = B.clone().sub(A)
    const perp = new THREE.Vector2(-dir.y, dir.x).normalize()
    const C = mid.clone().addScaledVector(perp, (pi % 2 ? 1 : -1) * 0.35 * dir.length() * 0.3)
    const n = Math.round(dir.length() * 5500)
    for (let i = 0; i < n; i++) {
      const s = Math.random(), u = (Math.random() - 0.5) * 0.32
      const P = A.clone().multiplyScalar((1 - s) ** 2).addScaledVector(C, 2 * s * (1 - s)).addScaledVector(B, s * s)
      const tan = C.clone().sub(A).multiplyScalar(2 * (1 - s)).addScaledVector(B.clone().sub(C), 2 * s).normalize()
      const side = new THREE.Vector2(-tan.y, tan.x)
      const x = P.x + side.x * u, z = P.y + side.y * u
      if (insideCast(x, z, 0.08)) continue
      push(1, [x, 0, z], [pi, s, u], [0, 0, 0], [0, 1, 0], [side.x, side.y])
    }
  })
  // casts: grains on the faces of each mould (and a few inside), each with a home on the dune nearby and a pile to crumble into
  CASTS.forEach((c, ci) => {
    const ground = dune(c.x, c.z)
    const faces = [
      { a: c.w * c.d, f: () => [(Math.random() - 0.5) * c.w, c.h, (Math.random() - 0.5) * c.d], n: [0, 1, 0] },
      { a: c.w * c.h, f: () => [(Math.random() - 0.5) * c.w, Math.random() * c.h, c.d / 2], n: [0, 0, 1] },
      { a: c.w * c.h, f: () => [(Math.random() - 0.5) * c.w, Math.random() * c.h, -c.d / 2], n: [0, 0, -1] },
      { a: c.d * c.h, f: () => [c.w / 2, Math.random() * c.h, (Math.random() - 0.5) * c.d], n: [1, 0, 0] },
      { a: c.d * c.h, f: () => [-c.w / 2, Math.random() * c.h, (Math.random() - 0.5) * c.d], n: [-1, 0, 0] },
    ]
    const total = faces.reduce((s, f) => s + f.a, 0)
    const R = Math.max(c.w, c.d) * 0.75 + 0.35, H = c.h * 0.45
    for (let i = 0; i < 24000; i++) {
      let pick = Math.random() * total, face = faces[0]
      for (const f of faces) { if ((pick -= f.a) <= 0) { face = f; break } }
      const [lx, ly, lz] = face.f()
      // soften the top edges: sand casts are never knife-sharp
      const edge = Math.max(Math.abs(lx) / (c.w / 2), Math.abs(lz) / (c.d / 2))
      const y = ly - Math.max(0, edge - 0.88) * 0.25 * (ly / c.h)
      const ha = Math.random() * Math.PI * 2, hr = R + Math.random() * 1.2
      const pr = R * Math.sqrt(Math.random()), pa = Math.random() * Math.PI * 2
      push(2, [c.x + Math.cos(ha) * hr, 0, c.z + Math.sin(ha) * hr],
        [c.x + lx, ground + y, c.z + lz],
        [c.x + Math.cos(pa) * pr, ground + H * (1 - pr / R) + 0.01, c.z + Math.sin(pa) * pr],
        face.n, [ci, y / c.h])
    }
  })

  const g = new THREE.BufferGeometry()
  const f32 = (a: number[], k: number) => new THREE.BufferAttribute(new Float32Array(a), k)
  g.setAttribute('position', f32(pos, 3)); g.setAttribute('aKind', f32(kind, 1)); g.setAttribute('aRand', f32(rand, 1))
  g.setAttribute('aTarget', f32(target, 3)); g.setAttribute('aPile', f32(pile, 3)); g.setAttribute('aNormal', f32(normal, 3)); g.setAttribute('aLat', f32(lat, 2))
  return g
}

export function mountSand(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  const scene = new THREE.Scene()
  scene.background = BG
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60)

  // rake trail ping-pong
  const RW = 384, RH = Math.round(384 * FIELD.d / FIELD.w)
  const rt = () => new THREE.WebGLRenderTarget(RW, RH, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false })
  let rakeA = rt(), rakeB = rt()
  const rakeMat = new THREE.ShaderMaterial({
    uniforms: { uPrev: { value: null }, uTexel: { value: new THREE.Vector2(1 / RW, 1 / RH) }, uMouse: { value: new THREE.Vector2(-1, -1) }, uAspect: { value: new THREE.Vector2(FIELD.w / FIELD.d, 1) }, uDig: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: rakeFrag,
  })
  const rakeScene = new THREE.Scene(), rakeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  rakeScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), rakeMat))

  const packets = Array.from({ length: PACKETS }, () => new THREE.Vector4())
  const flare = [0, 0, 0, 0, 0]
  const uniforms = {
    uTime: { value: 0 }, uClock: { value: 0 }, uPR: { value: renderer.getPixelRatio() }, uSize: { value: 7 }, uCrumble: { value: 0 }, uSmooth: { value: 0 },
    uRake: { value: rakeA.texture }, uField: { value: new THREE.Vector4(FIELD.x0, FIELD.z0, FIELD.w, FIELD.d) }, uTexel: { value: new THREE.Vector2(1 / RW, 1 / RH) },
    uPackets: { value: packets }, uFlare: { value: flare },
  }
  const grains = new THREE.Points(buildGrains(), new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag }))
  grains.frustumCulled = false
  scene.add(grains)

  // moulds: glowing wireframes that lower onto the sand, hold while it's poured, then lift away
  const moulds = CASTS.map((c) => {
    const m = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(c.w + 0.04, c.h + 0.02, c.d + 0.04)),
      new THREE.LineBasicMaterial({ color: new THREE.Color(1.6, 1.0, 0.45), transparent: true, opacity: 0 }))
    scene.add(m)
    return m
  })

  const composer = new EffectComposer(renderer)
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.45, 0.78)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())

  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight
    renderer.setSize(w, h, false); composer.setSize(w, h); bloom.resolution.set(w, h)
    camera.aspect = w / h; camera.updateProjectionMatrix()
    uniforms.uSize.value = 7 * (h / 900) * (camera.aspect < 1 ? 1.3 : 1)
  }
  resize()
  addEventListener('resize', resize)

  // cursor = rake: project onto the floor and dig in proportion to speed
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3()
  const pointer = new THREE.Vector2(), last = new THREE.Vector3(), mouseUv = new THREE.Vector2(-1, -1)
  let dig = 0, hasLast = false
  const onMove = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect()
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    pointer.copy(ndc)
    ray.setFromCamera(ndc, camera)
    if (!ray.ray.intersectPlane(floor, hit)) return
    if (hasLast) dig = Math.min(0.6, dig + hit.distanceTo(last) * 3)
    last.copy(hit); hasLast = true
    mouseUv.set((hit.x - FIELD.x0) / FIELD.w, (hit.z - FIELD.z0) / FIELD.d)
  }
  addEventListener('pointermove', onMove)

  const clock = new THREE.Clock()
  let start = 0, crumbleTarget = 0, manual = 0, nextPacket = 0, raf = 0
  const ease = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c) }

  const frame = () => {
    raf = requestAnimationFrame(frame)
    const dt = Math.min(clock.getDelta(), 0.05), now = clock.elapsedTime, t = (now - start) % T.loop
    uniforms.uTime.value = t; uniforms.uClock.value = now
    manual += (crumbleTarget - manual) * (1 - Math.exp(-dt * 1.6))
    uniforms.uCrumble.value = Math.max(manual, ease((t - T.crumble) / 2.6))       // the loop crumbles on its own; the button previews scrolling away
    uniforms.uSmooth.value = ease((t - T.smooth) / 2.2)

    // slow, low drift; a touch of parallax from the pointer
    camera.position.set(Math.sin(now * 0.04) * 0.2 + pointer.x * 0.12, 1.35 + pointer.y * 0.05, 7.4)
    camera.lookAt(0.2, 0.25, -1.0)

    // moulds: lower, hold, lift
    moulds.forEach((m, i) => {
      const c = CASTS[i], ground = dune(c.x, c.z)
      const down = ease((t - T.mould - i * 0.15) / 0.9), up = ease((t - T.lift - i * 0.12) / 0.9)
      m.position.set(c.x, ground + c.h / 2 + (1 - down) * 2.2 + up * 1.6, c.z)
      ;(m.material as THREE.LineBasicMaterial).opacity = down * (1 - up) * 0.9
    })

    // events travel the grooves once the casts stand
    if (t > T.live && t < T.crumble - 1 && uniforms.uCrumble.value < 0.1 && now > nextPacket) {
      const free = packets.find((p) => p.z <= 0)
      if (free) { const dir = Math.random() > 0.5 ? 1 : -1; free.set((Math.random() * PATHS.length) | 0, dir > 0 ? 0 : 1, 1, dir) }
      nextPacket = now + 1.2 + Math.random() * 1.4
    }
    packets.forEach((p) => {
      if (p.z <= 0) return
      p.y += p.w * dt * 0.32
      if (p.y > 1.05 || p.y < -0.05) { flare[PATHS[p.x][p.w > 0 ? 1 : 0]] = 1; p.z = 0 }
    })
    for (let i = 0; i < 5; i++) flare[i] = Math.max(0, flare[i] - dt * 1.2)

    // rake trail
    rakeMat.uniforms.uPrev.value = rakeA.texture
    rakeMat.uniforms.uMouse.value.copy(mouseUv)
    rakeMat.uniforms.uDig.value = dig
    dig *= 0.6
    renderer.setRenderTarget(rakeB); renderer.render(rakeScene, rakeCam); renderer.setRenderTarget(null)
    ;[rakeA, rakeB] = [rakeB, rakeA]
    uniforms.uRake.value = rakeA.texture

    composer.render()
  }
  frame()

  return {
    replay() { start = clock.elapsedTime; crumbleTarget = 0; manual = 0; packets.forEach((p) => (p.z = 0)) },
    crumble(on: boolean) { crumbleTarget = on ? 1 : 0 },
    dispose() {
      cancelAnimationFrame(raf)
      removeEventListener('resize', resize); removeEventListener('pointermove', onMove)
      grains.geometry.dispose(); (grains.material as THREE.Material).dispose()
      moulds.forEach((m) => { m.geometry.dispose(); (m.material as THREE.Material).dispose() })
      rakeA.dispose(); rakeB.dispose(); rakeMat.dispose(); composer.dispose(); renderer.dispose()
    },
  }
}
