// Turns the meshes under a root into hologram particles (or bronze and gold metal sand) with glowing edges.
// Points and edges are children of each mesh, so poses and animations carry over; the mesh itself stops drawing.
// `assemble` (0..1) scatters the particles out or pulls them in, which is what scroll drives.
import * as THREE from 'three'
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js'

const vert = /* glsl */ `
  uniform float uTime, uAssemble, uSize, uPR, uOpacity, uGlow, uPulse, uRadius, uSand;
  uniform vec3 uColor, uPulseColor;
  attribute vec3 aStart; attribute float aRand, aDelay;
  varying vec3 vColor; varying float vAlpha;
  float hash(float n) { return fract(sin(n) * 43758.5453); }
  void main() {
    float k = clamp(uAssemble * 1.35 - aDelay * 0.35, 0.0, 1.0);
    k = k * k * (3.0 - 2.0 * k);
    // in flight: sand falls (slow, then faster) and drifts; otherwise a straight line
    float t = 1.0 - k;
    vec3 p = mix(position, aStart, t);
    p.y = mix(p.y, position.y + (aStart.y - position.y) * t * t, uSand);
    p.x += sin(uTime * 0.9 + aRand * 20.0) * t * k * 0.25 * uSand;
    p += normal * sin(uTime * 1.7 + aRand * 60.0) * 0.003;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(uSize * uPR / max(-mv.z, 0.1), 0.0, 24.0) * (1.0 + uGlow * 1.5);   // room for the halo
    gl_PointSize *= mix(1.0, mix(0.55, 1.7, pow(hash(aRand * 3.3), 3.0)), uSand);            // sand: mostly fine grains
    // neurons: as the flare spreads, only some particles fire, each a little off the front
    float front = uRadius * (1.05 - uPulse * 0.75) + (hash(aRand * 31.0) - 0.5) * uRadius * 0.35;
    float wave = uPulse * exp(-pow((length(position) - front) / (uRadius * 0.12), 2.0)) * step(0.62, hash(aRand * 13.7));
    float idle = pow(hash(aRand * 57.0 + floor(uTime * 2.0 + aRand * 7.0)), 80.0) * uGlow;   // a few fire on their own
    gl_PointSize *= 1.0 + (wave + idle) * 1.3;
    vec3 n0 = normalMatrix * normal;
    vec3 n = dot(n0, n0) > 1e-8 ? normalize(n0) : vec3(0.0, 0.0, 1.0);
    float facing = dot(n, normalize(-mv.xyz)), rim = 1.0 - abs(facing);
    float scan = smoothstep(0.03, 0.0, abs(fract((modelMatrix * vec4(p, 1.0)).y * 1.5 - uTime * 0.35) - 0.5));
    float flick = 0.85 + 0.15 * hash(aRand * 91.0 + floor(uTime * 20.0));
    vec3 holo = uColor * (0.7 + rim * 0.9 + scan * 0.8);
    // metal sand: each grain somewhere between bronze and gold, with a tumbling facet that catches the light
    vec3 metal = mix(vec3(0.62, 0.34, 0.16), vec3(1.0, 0.74, 0.34), hash(aRand * 7.1));
    float a = uTime * (0.3 + hash(aRand * 5.3) * 0.6) + aRand * 40.0;
    vec3 facet = normalize(vec3(cos(a) * (hash(aRand * 11.0) - 0.5), hash(aRand * 17.0) - 0.5, sin(a) * (hash(aRand * 23.0) - 0.5) + 0.2));
    float glint = pow(max(dot(facet, normalize(vec3(0.35, 0.6, 1.0))), 0.0), 40.0);
    vec3 sand = metal * (0.4 + rim * 0.55 + scan * 0.3) + vec3(1.0, 0.88, 0.62) * glint * 4.0;
    vec3 base = mix(holo, sand, uSand);
    vColor = base * (1.0 + t * 1.5);                                                       // hot while in flight
    vColor += uPulseColor * wave * 3.0 + base * idle * 1.5;
    vAlpha = (0.6 * (wave + idle) + uOpacity) * flick * mix(0.35, 1.0, smoothstep(-0.35, 0.15, facing)) * (0.15 + 0.85 * k) * step(0.002, uAssemble);
  }`
const frag = /* glsl */ `
  uniform float uGlow;
  varying vec3 vColor; varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float disc = smoothstep(1.0, 0.2, d);
    float glow = exp(-d * d * 14.0) + 0.18 * (1.0 - d) * (1.0 - d);   // bright pinpoint, faint falloff
    gl_FragColor = vec4(vColor, vAlpha * mix(disc, glow, uGlow));
  }`

type Opts = {
  density?: number                  // particles per unit of surface area
  size?: number                     // point size at 900px canvas height
  glow?: number                     // 0 = crisp discs, 1 = soft glowing points
  sand?: number                     // 0 = hologram, 1 = bronze and gold metal sand that pours and piles
  tint?: THREE.Color; tintK?: number // pull material colours toward one hologram colour
  skip?: (m: THREE.Mesh) => boolean
}
type Shell = { mesh: THREE.Mesh; mat: THREE.Material; points: THREE.Points; edges: THREE.LineSegments; uColor: THREE.Color; uOpacity: { value: number }; uPulse: { value: number }; uPulseColor: THREE.Color }

const area = (g: THREE.BufferGeometry) => {
  const p = g.attributes.position, idx = g.index, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  const n = idx ? idx.count : p.count
  let s = 0
  for (let i = 0; i < n; i += 3) {
    const [i0, i1, i2] = idx ? [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)] : [i, i + 1, i + 2]
    a.fromBufferAttribute(p, i0); b.fromBufferAttribute(p, i1); c.fromBufferAttribute(p, i2)
    s += b.sub(a).cross(c.sub(a)).length() / 2
  }
  return s
}
const col = new THREE.Color()
const BRONZE = new THREE.Color(0.75, 0.45, 0.22)

export function holo(root: THREE.Object3D, { density = 2000, size = 20, glow = 0, sand = 0, tint = new THREE.Color(0.3, 1.35, 0.9), tintK = 0, skip }: Opts = {}) {
  const shared = { uTime: { value: 0 }, uAssemble: { value: 0 }, uSize: { value: size }, uPR: { value: 1 }, uGlow: { value: glow }, uSand: { value: sand } }
  const shells: Shell[] = []
  const meshes: THREE.Mesh[] = []
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.isMesh && !(m as THREE.InstancedMesh).isInstancedMesh && !m.userData.holo && !Array.isArray(m.material) && !skip?.(m)) meshes.push(m)
  })
  for (const mesh of meshes) {
    const geo = mesh.geometry
    const count = Math.round(Math.min(5000, Math.max(16, area(geo) * density)))
    const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), start = new Float32Array(count * 3), rand = new Float32Array(count), delay = new Float32Array(count)
    const sampler = new MeshSurfaceSampler(new THREE.Mesh(geo)).build(), p = new THREE.Vector3(), n = new THREE.Vector3()
    if (!geo.boundingBox) geo.computeBoundingBox()
    const lo = geo.boundingBox!.min.y, hi = geo.boundingBox!.max.y
    for (let i = 0; i < count; i++) {
      sampler.sample(p, n)
      p.toArray(pos, i * 3); n.toArray(nor, i * 3)
      rand[i] = Math.random()
      if (sand) {
        // poured: each grain lands below the shape, blown a little downwind, and the top pours first
        const fall = p.y - lo + 0.3 + Math.random() * 0.9
        start.set([p.x + fall * 0.35 + (Math.random() - 0.5) * 0.5, p.y - fall, p.z + (Math.random() - 0.5) * 0.6], i * 3)
        delay[i] = 0.3 * rand[i] + 0.7 * (hi > lo ? (p.y - lo) / (hi - lo) : 0.5)
      } else {
        const r = 0.4 + Math.random() * 1.2, th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1)
        start.set([p.x + r * Math.sin(ph) * Math.cos(th), p.y + r * Math.cos(ph) * 0.6, p.z + r * Math.sin(ph) * Math.sin(th)], i * 3)
        delay[i] = rand[i]
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
    g.setAttribute('aStart', new THREE.BufferAttribute(start, 3)); g.setAttribute('aRand', new THREE.BufferAttribute(rand, 1)); g.setAttribute('aDelay', new THREE.BufferAttribute(delay, 1))
    const uColor = new THREE.Color(), uOpacity = { value: 1 }, uPulse = { value: 0 }, uPulseColor = new THREE.Color()
    if (!geo.boundingSphere) geo.computeBoundingSphere()
    const points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { ...shared, uColor: { value: uColor }, uOpacity, uPulse, uPulseColor: { value: uPulseColor }, uRadius: { value: geo.boundingSphere!.radius } }, vertexShader: vert, fragmentShader: frag,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }))
    points.frustumCulled = false
    // Tron: the hard edges glow as lines
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 28), new THREE.LineBasicMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    }))
    mesh.add(points, edges)
    const mat = mesh.material as THREE.Material
    mat.visible = false
    mesh.userData.holo = true
    shells.push({ mesh, mat, points, edges, uColor, uOpacity, uPulse, uPulseColor })
  }

  return {
    // call every frame; colours follow the original materials, so existing colour animations keep working
    update(t: number, assemble: number, height: number, pr: number) {
      shared.uTime.value = t; shared.uAssemble.value = assemble; shared.uSize.value = size * (height / 900); shared.uPR.value = pr
      for (const s of shells) {
        const m = s.mat as THREE.MeshStandardMaterial
        col.copy(m.color ?? tint)
        if (m.emissive && m.emissiveIntensity) col.add(m.emissive).multiplyScalar(0.5 + m.emissiveIntensity * 0.5)
        if (col.r + col.g + col.b < 0.6) col.addScalar(0.15)       // dark materials still read as light
        s.uColor.copy(col.lerp(tint, tintK)).multiplyScalar(1.3)
        // a mesh flares when its userData.pulse (1 -> 0) and pulseColor are set
        s.uPulse.value = s.mesh.userData.pulse ?? 0
        if (s.mesh.userData.pulseColor) s.uPulseColor.copy(s.mesh.userData.pulseColor)
        s.uOpacity.value = m.transparent ? Math.min(1, m.opacity * 1.6) : 1
        const em = s.edges.material as THREE.LineBasicMaterial
        em.color.copy(s.uColor).lerp(BRONZE, sand).multiplyScalar(0.7)
        em.opacity = s.uOpacity.value * assemble ** 3 * 0.8              // edges snap on once the particles have landed
      }
    },
    dispose() {
      for (const s of shells) {
        s.mesh.remove(s.points, s.edges)
        s.points.geometry.dispose(); (s.points.material as THREE.Material).dispose()
        s.edges.geometry.dispose(); (s.edges.material as THREE.Material).dispose()
        s.mat.visible = true; delete s.mesh.userData.holo
      }
    },
  }
}
export type Holo = ReturnType<typeof holo>
