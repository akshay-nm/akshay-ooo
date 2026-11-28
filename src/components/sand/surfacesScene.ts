// Different 3D surfaces drawn with the same sand (sandSurface.ts): an "akshay.ooo" wordmark and five bounded-context
// blocks. Each surface has its own sinks, in its own coordinates.
import * as THREE from 'three'
import { FontLoader } from 'three/addons/loaders/FontLoader.js'
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Look } from './emitters'
import { grainsFromGeometry, sandSurface, type SandSurface } from './sandSurface'
import { createStage } from './stage'

const FONT_URL = 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/fonts/helvetiker_bold.typeface.json'
const LOOK: Look = { light: new THREE.Vector3(-0.6, 0.5, 0.7), fogColor: new THREE.Color(0.06, 0.045, 0.035), fogNear: 6, fogFar: 18, grain: 4, maxPx: 2.6 }
const GOLD: [THREE.Color, THREE.Color] = [new THREE.Color(0.45, 0.24, 0.1), new THREE.Color(1.0, 0.78, 0.38)]
const BRONZE: [THREE.Color, THREE.Color] = [new THREE.Color(0.32, 0.16, 0.07), new THREE.Color(0.78, 0.5, 0.24)]
const CONTEXTS = ['Billing', 'Accounts', 'Jobs', 'Notifications', 'Files']

// gentle bands across a surface, like strata in sandstone
const strata = (p: THREE.Vector3) => 0.5 + 0.3 * Math.sin(p.y * 9 + Math.sin(p.x * 1.7) * 1.5) + (Math.random() - 0.5) * 0.25

export function mountSurfaces(canvas: HTMLCanvasElement, onError: (msg: string) => void) {
  const stage = createStage(canvas, { fov: 30 })
  const surfaces: SandSurface[] = []
  const add = (s: SandSurface, at: THREE.Vector3, rotY = 0) => {
    s.object.position.copy(at); s.object.rotation.y = rotY
    stage.scene.add(s.object); surfaces.push(s); s.show(true)
    return s
  }

  // five blocks in a shallow arc: sand runs down their faces and up over their backs
  CONTEXTS.forEach((_, i) => {
    const t = i / (CONTEXTS.length - 1) - 0.5
    const h = 0.7 + ((i * 7) % 3) * 0.15
    const geo = new RoundedBoxGeometry(1.05, h, 0.9, 4, 0.12)
    geo.translate(0, h / 2, 0)
    const grains = grainsFromGeometry(geo, { density: 5500, palette: BRONZE, lum: strata })
    add(sandSurface(grains, LOOK, {
      grain: 4,
      streams: [
        { sink: new THREE.Vector3(0, -3, 1.2), emitters: 220, perEmitter: 5, speed: 0.08, life: [2, 5] },    // down the front
        { sink: new THREE.Vector3(0, 4, -2), emitters: 120, perEmitter: 5, speed: 0.06, life: [2, 5] },     // up over the back
      ],
    }),
      new THREE.Vector3(t * 6.6, -0.9, -Math.abs(t) * 1.6), -t * 0.6)
  })

  // the wordmark: sand streams left to right across it, the way you read it
  new FontLoader().loadAsync(FONT_URL)
    .then((font) => {
      const geo = new TextGeometry('akshay.ooo', { font, size: 0.85, depth: 0.28, curveSegments: 6, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.02, bevelSegments: 2 })
      geo.center()
      const grains = grainsFromGeometry(geo, { density: 6500, palette: GOLD, lum: strata })
      add(sandSurface(grains, LOOK, {
        grain: 4,
        streams: [   // left to right across the letters, the way you read them; bright gold over the darker bed
          { sink: new THREE.Vector3(12, -3, 2), emitters: 700, perEmitter: 4, speed: 0.12, life: [2, 5], color: [new THREE.Color(0.9, 0.66, 0.3), new THREE.Color(1.1, 0.9, 0.5)] },
          { sink: new THREE.Vector3(12, 3, -2), emitters: 500, perEmitter: 4, speed: 0.1, life: [2, 5] },
        ],
      }),
        new THREE.Vector3(0, 1.1, 0))
    })
    .catch(() => onError('could not load the wordmark font'))

  const target = new THREE.Vector3(0, 0.3, 0)
  stage.onFrame(({ clock, dt, sizeScale, pr, pointer }) => {
    surfaces.forEach((s) => s.update(clock, dt, sizeScale, pr))
    const a = Math.sin(clock * 0.07) * 0.35 + pointer.x * 0.25
    stage.camera.position.set(Math.sin(a) * 9, 1.3 - pointer.y * 0.3, Math.cos(a) * 9)
    stage.camera.lookAt(target)
  })

  return {
    replay() { surfaces.forEach((s) => s.replay()) },
    dispose() { surfaces.forEach((s) => s.dispose()); stage.dispose() },
  }
}
