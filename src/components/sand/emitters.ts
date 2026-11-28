// Particle emitters: each source keeps a few grains alive. A grain is born at its source, travels for a short
// randomised life (speed, sideways drift, meander, gravity), fades out and is born again. All of it runs in the
// vertex shader from one clock, so a layer costs one draw call and no per-frame CPU work.
import * as THREE from 'three'

export type Source = { p: THREE.Vector3; dir: THREE.Vector3; speed?: number }   // speed: multiplier for this source

export type EmitterSpec = {
  sources: Source[]
  perSource: number                       // grains alive per source
  life: [number, number]                  // seconds, min..max
  speed: [number, number]                 // units per second along dir, min..max
  gravity?: number                        // units/s² downward
  floor?: number                          // grains land here and stay put (y), instead of falling through
  drift?: number                          // random sideways wander over a life (units)
  meander?: number                        // sinuous sideways sway (units)
  jitter?: number                         // spread of the birth point around the source (units)
  fade?: [number, number]                 // fraction of a life spent fading in, and fading out
  color: [THREE.Color, THREE.Color]       // each grain picks a colour between these
  brightness?: number
  youth?: number                          // how much brighter a newborn grain is (0 = not at all)
  pulse?: { axis: THREE.Vector3; speed: number; wavelength: number; strength: number }   // bands of glow travelling along an axis
  // sources rise out of the floor with the land they sit on: start after `delay`, take `base + height * perUnit` seconds
  grow?: { delay: number; base: number; perUnit: number }
}

// the scene's look, shared by every layer: the sun, the distance haze, and one grain size for everything
// (grain: drawn size at one unit from the camera, for a 900px-tall canvas; maxPx caps the nearest grains)
export type Look = { light: THREE.Vector3; fogColor: THREE.Color; fogNear: number; fogFar: number; grain: number; maxPx: number }

const vert = /* glsl */ `
  uniform float uClock, uPR, uSize, uFloor, uGravity, uDrift, uMeander, uBright, uYouth, uMaxPx;
  uniform vec2 uFade;
  uniform vec3 uColorA, uColorB, uLight, uFogColor;
  uniform vec2 uFog;
  uniform vec4 uPulse; uniform vec3 uPulseAxis;
  uniform float uGrowT; uniform vec3 uGrow;
  attribute vec3 aOrigin, aVel, aSide;
  attribute float aLife, aSeed;
  varying vec3 vColor;
  float hash(float n) { return fract(sin(n) * 43758.5453); }
  void main() {
    float age = fract(uClock / aLife + aSeed * 13.0), t = age * aLife;
    vec3 o = aOrigin;
    if (uGrow.y > 0.0) {   // the source rises with the land, easing to a stop at its height
      float k = clamp((uGrowT - uGrow.x - aSeed * 0.25) / (uGrow.y + aOrigin.y * uGrow.z), 0.0, 1.0);
      o.y *= 1.0 - pow(1.0 - k, 3.0);
    }
    vec3 p = o + aVel * t;
    p.y -= 0.5 * uGravity * t * t;
    p += aSide * ((hash(aSeed * 9.0) - 0.5) * uDrift * age
      + sin(age * 6.2831 * mix(0.5, 1.5, hash(aSeed * 4.0)) + aSeed * 30.0) * uMeander * age);
    p.y = max(p.y, uFloor);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float fade = smoothstep(0.0, uFade.x, age) * smoothstep(1.0, 1.0 - uFade.y, age);
    gl_PointSize = min(uSize * uPR * mix(0.6, 1.4, pow(hash(aSeed * 3.3), 2.0)) * fade / max(-mv.z, 0.1), uMaxPx * uPR);

    vec3 vl = normalize(mat3(viewMatrix) * uLight), v = normalize(-mv.xyz);
    vec3 facet = normalize(vec3(hash(aSeed * 11.0), hash(aSeed * 19.0), hash(aSeed * 23.0)) - 0.5);
    float glint = pow(max(dot(facet, normalize(vl + v)), 0.0), 60.0);
    float glow = uPulse.z > 0.0 ? pow(max(0.0, sin((dot(p, uPulseAxis) - uClock * uPulse.x) * uPulse.y)), 80.0) * uPulse.z : 0.0;
    vec3 col = mix(uColorA, uColorB, hash(aSeed * 7.1)) * uBright * (1.0 + uYouth * (1.0 - age))
      + vec3(1.0, 0.86, 0.6) * glint * 1.5 + vec3(1.0, 0.85, 0.5) * glow * 2.0;
    vColor = mix(col, uFogColor, smoothstep(uFog.x, uFog.y, -mv.z));
  }`
const frag = /* glsl */ `
  varying vec3 vColor;
  void main() {
    if (length(gl_PointCoord - 0.5) > 0.5) discard;
    gl_FragColor = vec4(vColor, 1.0);
  }`

const UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0)
const lerp = (r: [number, number]) => r[0] + Math.random() * (r[1] - r[0])

export function emitterLayer(spec: EmitterSpec, look: Look) {
  const n = spec.sources.length * spec.perSource
  const origin = new Float32Array(n * 3), vel = new Float32Array(n * 3), side = new Float32Array(n * 3)
  const life = new Float32Array(n), seed = new Float32Array(n)
  const s = new THREE.Vector3(), j = spec.jitter ?? 0
  let k = 0
  for (const src of spec.sources) {
    const dir = src.dir.clone().normalize()
    s.crossVectors(dir, Math.abs(dir.y) > 0.9 ? X : UP).normalize()    // sideways: across the direction of travel
    for (let i = 0; i < spec.perSource; i++, k++) {
      origin.set([src.p.x + (Math.random() - 0.5) * j, src.p.y, src.p.z + (Math.random() - 0.5) * j], k * 3)
      vel.set(dir.clone().multiplyScalar(lerp(spec.speed) * (src.speed ?? 1)).toArray(), k * 3)
      side.set(s.toArray(), k * 3)
      life[k] = lerp(spec.life); seed[k] = Math.random()
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(origin, 3))   // three needs one; the shader uses aOrigin
  g.setAttribute('aOrigin', new THREE.BufferAttribute(origin, 3)); g.setAttribute('aVel', new THREE.BufferAttribute(vel, 3))
  g.setAttribute('aSide', new THREE.BufferAttribute(side, 3)); g.setAttribute('aLife', new THREE.BufferAttribute(life, 1))
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))

  const pulse = spec.pulse
  const uniforms = {
    uClock: { value: 0 }, uPR: { value: 1 }, uSize: { value: look.grain }, uMaxPx: { value: look.maxPx },
    uGravity: { value: spec.gravity ?? 0 }, uFloor: { value: spec.floor ?? -1e6 }, uDrift: { value: spec.drift ?? 0 }, uMeander: { value: spec.meander ?? 0 },
    uFade: { value: new THREE.Vector2(...(spec.fade ?? [0.15, 0.3])) },
    uColorA: { value: spec.color[0] }, uColorB: { value: spec.color[1] }, uBright: { value: spec.brightness ?? 1 }, uYouth: { value: spec.youth ?? 0 },
    uLight: { value: look.light.clone().normalize() }, uFogColor: { value: look.fogColor }, uFog: { value: new THREE.Vector2(look.fogNear, look.fogFar) },
    uPulse: { value: new THREE.Vector4(pulse?.speed ?? 0, pulse?.wavelength ?? 0, pulse?.strength ?? 0, 0) },
    uPulseAxis: { value: (pulse?.axis ?? UP).clone().normalize() },
    uGrowT: { value: 0 }, uGrow: { value: new THREE.Vector3(spec.grow?.delay ?? 0, spec.grow?.base ?? -1, spec.grow?.perUnit ?? 0) },
  }
  const points = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag }))
  points.frustumCulled = false
  return {
    points,
    // per frame: the clock, the size scale the scene uses for its canvas height, and seconds since the land started growing
    update(clock: number, sizeScale: number, pr: number, growT = 1e6) {
      uniforms.uClock.value = clock; uniforms.uSize.value = look.grain * sizeScale; uniforms.uPR.value = pr; uniforms.uGrowT.value = growT
    },
    dispose() { g.dispose(); (points.material as THREE.Material).dispose() },
  }
}
export type EmitterLayer = ReturnType<typeof emitterLayer>
