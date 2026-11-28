// The shared shell for sand scenes: renderer, camera, bloom, resize, pointer and the frame loop.
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'

export type Frame = { clock: number; dt: number; sizeScale: number; pr: number; pointer: THREE.Vector2 }

export function createStage(canvas: HTMLCanvasElement, opts: { fov?: number; bloom?: number; background?: THREE.Color } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  const scene = new THREE.Scene()
  scene.background = opts.background ?? new THREE.Color('#07090F')
  const camera = new THREE.PerspectiveCamera(opts.fov ?? 32, 1, 0.05, 60)
  const composer = new EffectComposer(renderer)
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), opts.bloom ?? 0.35, 0.4, 0.82)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())

  let sizeScale = 1
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight
    renderer.setSize(w, h, false); composer.setSize(w, h); bloom.resolution.set(w, h)
    camera.aspect = w / h; camera.updateProjectionMatrix()
    sizeScale = h / 900
  }
  resize()
  addEventListener('resize', resize)
  const pointer = new THREE.Vector2()
  const onMove = (e: PointerEvent) => pointer.set(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5)
  addEventListener('pointermove', onMove)

  const clock = new THREE.Clock(), steps: Array<(f: Frame) => void> = []
  let raf = 0, last = 0
  const frame = () => {
    raf = requestAnimationFrame(frame)
    const now = clock.getElapsedTime(), dt = Math.min(0.05, now - last); last = now
    const f = { clock: now, dt, sizeScale, pr: renderer.getPixelRatio(), pointer }
    steps.forEach((s) => s(f))
    composer.render()
  }
  frame()

  return {
    scene, camera, renderer,
    onFrame(step: (f: Frame) => void) { steps.push(step) },
    dispose() {
      cancelAnimationFrame(raf)
      removeEventListener('resize', resize); removeEventListener('pointermove', onMove)
      composer.dispose(); renderer.dispose()
    },
  }
}
