// The hologram avatar (head and neck) as a metal-sand surface (see sandSurface.ts), with the camera swaying around it.
// The grains come from /lab-private/avatar.json (exported from the hologram experiment; gitignored, it's a face).
import * as THREE from 'three'
import type { Look } from './emitters'
import { sandSurface, type Grains, type SandSurface } from './sandSurface'
import { createStage } from './stage'

// a shorter forehead: everything above the brow line (y in the exported data; the chin is at 0.98) is squashed to this
const BROW_Y = 1.465, ABOVE_BROW = 0.82
// head coordinates: y 0 is the base of the neck, the crown is about 1.0 up, +z is the face
const SINKS: [THREE.Vector3, THREE.Vector3] = [
  new THREE.Vector3(0, -1.6, 0.4),    // A: below and in front -> down the face and neck
  new THREE.Vector3(0, 2.2, -1.2),    // B: above and behind -> up and back over the crown
]
const LOOK: Look = { light: new THREE.Vector3(-0.6, 0.5, 0.7), fogColor: new THREE.Color(0.06, 0.045, 0.035), fogNear: 4, fogFar: 12, grain: 3.2, maxPx: 2.4 }

// metals: the photo's light and dark become dark copper to bright gold on the skin
const SKIN: [THREE.Color, THREE.Color] = [new THREE.Color(0.36, 0.17, 0.07), new THREE.Color(1.0, 0.78, 0.38)]
const HAIR = new THREE.Color(0.3, 0.17, 0.08)
const smooth = (a: number, b: number, x: number) => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

// exported rows: [x, y, z, nx, ny, nz, lum, kind]; kinds 0 skin, 1 overshirt, 2 hair, 3 tee. Head and neck only.
function toGrains(data: number[]): Grains {
  const keep: number[] = []
  for (let i = 0; i < data.length; i += 8) if (data[i + 7] === 0 || data[i + 7] === 2) keep.push(i)
  for (const o of keep) {
    if (data[o + 1] <= BROW_Y) continue
    data[o + 1] = BROW_Y + (data[o + 1] - BROW_Y) * ABOVE_BROW
    // squashing a surface tilts its normal the other way: scale ny by 1/k, renormalise
    const nx = data[o + 3], ny = data[o + 4] / ABOVE_BROW, nz = data[o + 5], l = Math.hypot(nx, ny, nz) || 1
    data[o + 3] = nx / l; data[o + 4] = ny / l; data[o + 5] = nz / l
  }
  let minY = Infinity
  for (const o of keep) minY = Math.min(minY, data[o + 1])
  const n = keep.length, position = new Float32Array(n * 3), normal = new Float32Array(n * 3), color = new Float32Array(n * 3), c = new THREE.Color()
  keep.forEach((o, i) => {
    position.set([data[o], data[o + 1] - minY, data[o + 2]], i * 3)
    normal.set([data[o + 3], data[o + 4], data[o + 5]], i * 3)
    ;(data[o + 7] === 2 ? c.copy(HAIR) : c.copy(SKIN[0]).lerp(SKIN[1], smooth(0.08, 0.75, data[o + 6]))).toArray(color, i * 3)
  })
  return { position, normal, color }
}

export function mountAvatar(canvas: HTMLCanvasElement, onError: (msg: string) => void) {
  const stage = createStage(canvas)
  let surface: SandSurface | null = null

  fetch('/lab-private/avatar.json')
    .then((r) => { if (!r.ok) throw new Error(`avatar data missing (${r.status}): export it from the hologram experiment`); return r.json() })
    .then((data: number[]) => {
      surface = sandSurface(toGrains(data), LOOK, {
        grain: 3.2,
        streams: SINKS.map((sink) => ({ sink, emitters: 1500, perEmitter: 3, speed: 0.04, life: [1.5, 3.5] as [number, number], width: 0.01 })),
        fadeBelow: { y: 0, soft: 0.12 },   // the neck fades out at its base
      })
      stage.scene.add(surface.object)
      surface.show(true)
    })
    .catch((e: Error) => onError(e.message))

  const target = new THREE.Vector3(0, 0.6, 0)
  stage.onFrame(({ clock, dt, sizeScale, pr, pointer }) => {
    surface?.update(clock, dt, sizeScale, pr)
    // sway slowly between three-quarter views
    const a = -0.35 + Math.sin(clock * 0.08) * 0.55 + pointer.x * 0.3
    stage.camera.position.set(Math.sin(a) * 2.5, 0.7 - pointer.y * 0.15, Math.cos(a) * 2.5)
    stage.camera.lookAt(target)
  })

  return {
    replay() { surface?.replay() },
    dispose() { surface?.dispose(); stage.dispose() },
  }
}
