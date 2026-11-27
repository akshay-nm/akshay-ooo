// Shared state between the 3D hero scene and the story UI next to it.
// Phase changes are rare (React re-renders); counters change often (written straight to the DOM).

type Listener = () => void
type Counter = 'ev' | 'ok' | 'bug'

let phase = 0
let replays = 0
const listeners = new Set<Listener>()
const counts: Record<Counter, number> = { ev: 0, ok: 0, bug: 0 }
const counterEls: Partial<Record<Counter, HTMLElement | null>> = {}

const emit = () => listeners.forEach((l) => l())

export const heroStore = {
  subscribe(l: Listener) {
    listeners.add(l)
    return () => { listeners.delete(l) }
  },
  getPhase: () => phase,
  getReplays: () => replays,
  setPhase(p: number) {
    if (p !== phase) { phase = p; emit() }
  },
  replay() {
    replays++
    phase = 0
    ;(Object.keys(counts) as Counter[]).forEach((k) => heroStore.setCount(k, 0))
    emit()
  },
  bindCounter(k: Counter, el: HTMLElement | null) {
    counterEls[k] = el
    if (el) el.textContent = counts[k].toLocaleString()
  },
  setCount(k: Counter, n: number) {
    counts[k] = n
    const el = counterEls[k]
    if (el) el.textContent = n.toLocaleString()
  },
  bump(k: Counter) { heroStore.setCount(k, counts[k] + 1) },
}

export const PHASE = { plan: 1.4, bounds: 2.9, build: 4.2, verify: 5.2, hint: 9 }
export const phaseAt = (t: number) =>
  t < PHASE.plan ? 0 : t < PHASE.bounds ? 1 : t < PHASE.build ? 2 : t < PHASE.verify ? 3 : t < PHASE.hint ? 4 : 5
