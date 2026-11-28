// Which section of the home page is on screen. Scroll gestures change sections; they never scrub content.
// Each section plays its own content on its own clock, from the moment it becomes current (see `since`).
//
//   0          the hero
//   1..ISSUES  the issues in "What I fix" (they share one screen: changing issue doesn't move the page)
//   FREE       everything below: ordinary scrolling
import { ISSUES } from './content'
import { scrollToY } from './SmoothScroll'

export const ISSUE_COUNT = ISSUES.length
export const FREE = ISSUE_COUNT + 1
export const issueOf = (i: number) => (i >= 1 && i <= ISSUE_COUNT ? i - 1 : null)

type Listener = () => void
let current = 0, since = 0
const listeners = new Set<Listener>()
let goTo: ((i: number) => void) | null = null

export const deck = {
  subscribe(l: Listener) { listeners.add(l); return () => { listeners.delete(l) } },
  get: () => current,
  since: () => since,                 // performance.now() when the current section became current
  go: (i: number) => goTo?.(i),       // ask the controller to move (the issue dots use this)
}
// delayMs: when the section's own clock starts (after the page has finished gliding to it)
function set(i: number, delayMs = 0) {
  if (i === current) return
  current = i; since = performance.now() + delayMs
  listeners.forEach((l) => l())
}

// The controller: wheel flicks, keys and swipes step one section; input during a move queues up (press twice to skip
// one); holding a key is one press. Hero <-> issues and issues <-> below glide the page; issue <-> issue doesn't.
// Scrollbar drags and anchor links are noticed and settled. Returns a cleanup.
export function installDeck() {
  const GLIDE = 1   // seconds
  const hero = () => document.querySelector<HTMLElement>('.home .hero')
  const fixes = () => document.querySelector<HTMLElement>('.home .fixes')
  const yOf = (i: number) => {
    const f = fixes()
    if (!f || i === 0) return 0
    return i <= ISSUE_COUNT ? f.offsetTop : f.offsetTop + f.offsetHeight
  }
  let glideEnd = 0, touchY: number | null = null, lastWheel = 0, lastAbs = 0, wheelUsed = false
  const gliding = () => performance.now() < glideEnd

  const go = (i: number) => {
    i = Math.max(0, Math.min(FREE, i))
    const glide = Math.abs(scrollY - yOf(i)) > 2
    set(i, glide ? GLIDE * 1000 : 0)   // its content starts once the page has arrived
    if (glide) { glideEnd = performance.now() + GLIDE * 1000; scrollToY(yOf(i), GLIDE) }
  }
  goTo = go

  // where a step in this direction goes; null when the step isn't ours (ordinary scrolling below the section)
  const target = (dir: 1 | -1) => {
    const cur = current
    if (cur === FREE) return dir < 0 && scrollY <= yOf(FREE) + 4 ? ISSUE_COUNT : null   // just below the section: step back in
    const next = cur + dir
    return next < 0 ? null : next
  }
  const step = (dir: 1 | -1) => {
    const t = target(dir)
    if (t === null) return false
    go(t)
    return true
  }
  const ours = () => current !== FREE || gliding()   // whether page-scrolling input should be held still

  const onWheel = (e: WheelEvent) => {
    if (Math.abs(e.deltaY) < 2 || e.ctrlKey) return
    const now = performance.now(), abs = Math.abs(e.deltaY)
    // a trackpad flick is a stream of decaying deltas; a pause or a rising delta starts a new flick
    const fresh = now - lastWheel > 150 || abs > lastAbs * 1.3 + 4
    lastWheel = now; lastAbs = abs
    if (fresh) wheelUsed = step(e.deltaY > 0 ? 1 : -1)
    if (wheelUsed && ours()) { e.preventDefault(); e.stopPropagation() }   // capture phase: Lenis never sees it
  }
  const onKey = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]')) return
    const dir = e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey) ? 1
      : e.key === 'ArrowUp' || e.key === 'PageUp' || (e.key === ' ' && e.shiftKey) ? -1 : 0
    if (!dir) return
    if (e.repeat) { if (ours() && target(dir) !== null) e.preventDefault(); return }   // holding is one press
    if (step(dir)) e.preventDefault()
  }
  const onTouchStart = (e: TouchEvent) => { touchY = e.touches[0].clientY }
  const onTouchMove = (e: TouchEvent) => {
    if (touchY === null) return
    if (ours() && target(touchY - e.touches[0].clientY > 0 ? 1 : -1) !== null) e.preventDefault()   // hold still; step on release
  }
  const onTouchEnd = (e: TouchEvent) => {
    if (touchY === null) return
    const dy = touchY - e.changedTouches[0].clientY
    touchY = null
    if (Math.abs(dy) > 30) step(dy > 0 ? 1 : -1)
  }
  // scrolled by other means (scrollbar, anchor links, ordinary scrolling below): work out where we are and settle
  const onScroll = () => {
    if (gliding()) return
    const f = fixes(), h = hero()
    if (!f || !h) return
    const y = scrollY, top = f.offsetTop, bottom = top + f.offsetHeight
    if (y < h.offsetHeight * 0.5) set(0)
    else if (y < bottom - 2) { if (current === 0 || current === FREE) go(current === FREE ? ISSUE_COUNT : 1) }
    else set(FREE)
  }

  const capture = { passive: false, capture: true }
  addEventListener('wheel', onWheel, capture)
  addEventListener('keydown', onKey)
  addEventListener('touchstart', onTouchStart, { passive: true })
  addEventListener('touchmove', onTouchMove, { passive: false })
  addEventListener('touchend', onTouchEnd)
  addEventListener('scroll', onScroll, { passive: true })
  onScroll()   // a reload can land anywhere
  return () => {
    goTo = null
    removeEventListener('wheel', onWheel, capture)
    removeEventListener('keydown', onKey)
    removeEventListener('touchstart', onTouchStart)
    removeEventListener('touchmove', onTouchMove)
    removeEventListener('touchend', onTouchEnd)
    removeEventListener('scroll', onScroll)
  }
}
