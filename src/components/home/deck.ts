// Which section of the home page is on screen. Scroll gestures change sections; they never scrub content.
// Each section plays its own content on its own clock, from the moment it becomes current (see `since`).
//
//   0          the hero
//   1..ISSUES  the issues in "What I fix" (they share one screen: changing issue doesn't move the page)
//   FREE       everything below: ordinary scrolling
import { ISSUES } from './content'
import { gsap } from 'gsap'
import { scrollNow } from './SmoothScroll'

export const ISSUE_COUNT = ISSUES.length
export const FREE = ISSUE_COUNT + 1
export const issueOf = (i: number) => (i >= 1 && i <= ISSUE_COUNT ? i - 1 : null)

type Listener = () => void
export type Group = 'hero' | 'fixes' | 'free'
const GROUPS: Group[] = ['hero', 'fixes', 'free']
const groupOf = (i: number): Group => (i === 0 ? 'hero' : i === FREE ? 'free' : 'fixes')

// Every step is one GSAP timeline, built from wherever things are right now (so interrupting is continuous). It responds
// at once: the exit and the page glide both start the moment you scroll, on ease-out curves that move from the first frame.
//   exit    whatever is showing leaves (duration scaled by how present it still is)
//   travel  the page glides, if the section is elsewhere on the page (its own tween; see glide())
//   enter   the target arrives; between hero/issues/below it overlaps the glide (a negative gap), between issues it
//           follows the exit straight away (it's the same panel, so one issue's text at a time)
// A section's own content clock starts when its timeline ends (since()).
const LENGTH = {
  group: { exit: 0.5, gap: -0.15, enter: 0.55 },   // between hero, issues and below (~0.9 s)
  issue: { exit: 0.28, gap: 0.02, enter: 0.4 },    // between issues (~0.7 s)
}
const GLIDE = { at: 0, dur: 0.75 }                 // starts with the step, lasts 0.75 s
const EASE = 'power2.out'

// what the page reads: how present each group is, and which issue's content is showing and how present it is
const vals = { hero: 1, fixes: 0, free: 0, issue: 0 }
let current = 0, shownIssue = 0, entering = false, dir: 1 | -1 = 1, since = 0, reduced = false
let tl: gsap.core.Timeline | null = null
const listeners = new Set<Listener>()
let goTo: ((i: number) => void) | null = null

export const deck = {
  subscribe(l: Listener) { listeners.add(l); return () => { listeners.delete(l) } },
  get: () => current,
  transitioning: () => !!tl?.isActive(),
  since: () => since,                                       // when the current section's own clock starts
  group: (g: Group) => vals[g],                             // how present a group's content is right now (0..1)
  issue: () => ({ idx: shownIssue, p: vals.issue, entering, dir }),
  go: (i: number) => goTo?.(i),                             // ask the controller to move (the issue dots use this)
}

function begin(to: number) {
  if (to === current) return
  const from = current, gt = groupOf(to), ti = issueOf(to)
  const L = gt !== groupOf(from) ? LENGTH.group : LENGTH.issue
  const d = (s: number) => (reduced ? 0 : s)
  dir = to > from ? 1 : -1
  current = to
  tl?.kill()
  tl = gsap.timeline()

  // exit: every other group, and the current issue's content if a different issue is coming in
  let exitEnd = 0
  const out = (key: keyof typeof vals) => {
    if (vals[key] < 0.001) return
    const dur = d(L.exit * vals[key])
    tl!.to(vals, { [key]: 0, duration: dur, ease: EASE }, 0)
    exitEnd = Math.max(exitEnd, dur)
  }
  GROUPS.forEach((g) => { if (g !== gt) out(g) })
  const swap = ti !== null && ti !== shownIssue
  if (swap && vals.fixes > 0.001) { entering = false; out('issue') }
  const enterAt = exitEnd > 0 ? Math.max(0, exitEnd + d(L.gap)) : 0

  // enter: the target group (and the target issue's content), carrying on from wherever it already is
  const arrive = (key: keyof typeof vals, at: number) => {
    const v = vals[key]
    tl!.to(vals, { [key]: 1, duration: d(L.enter * (1 - v)), ease: EASE }, v > 0.05 ? 0 : at)
  }
  arrive(gt, enterAt)
  if (ti !== null && swap && vals.fixes > 0.001) {
    // a different issue: once the old one has left, the new one's content comes in from nothing
    tl.call(() => { shownIssue = ti; entering = true }, undefined, enterAt)
    tl.fromTo(vals, { issue: 0 }, { issue: 1, duration: d(L.enter), ease: EASE, immediateRender: false }, enterAt)
  } else if (ti !== null) {
    if (swap) { shownIssue = ti; vals.issue = 0 }   // arriving from outside the section: nothing to swap out
    entering = true
    arrive('issue', enterAt)                       // or the same issue: it carries on from where it is
  } else entering = false

  since = performance.now() + tl.duration() * 1000
  listeners.forEach((l) => l())
  return exitEnd
}

// The controller: wheel flicks, keys and swipes step one section; input during a move queues up (press twice to skip
// one); holding a key is one press. Hero <-> issues and issues <-> below glide the page; issue <-> issue doesn't.
// Scrollbar drags and anchor links are noticed and settled. Returns a cleanup.
export function installDeck() {
  reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const hero = () => document.querySelector<HTMLElement>('.home .hero')
  const fixes = () => document.querySelector<HTMLElement>('.home .fixes')
  const yOf = (i: number) => {
    const f = fixes()
    if (!f || i === 0) return 0
    return i <= ISSUE_COUNT ? f.offsetTop : f.offsetTop + f.offsetHeight
  }
  let touchY: number | null = null
  // One continuous scroll is one step, however long or hard; the next scroll is the next step. A gesture ends when:
  //  - the wheel goes quiet: GAP.trackpad (events come every ~16 ms) or GAP.mouse (notches come 30-100 ms apart)
  //  - it reverses direction
  //  - a new flick lands on the momentum of the last one. Momentum is a stream of fading deltas, but a noisy one, so
  //    compare averages (as Lethargy does): the last 3 deltas against the 5 before. A steady fade (several in a row)
  //    means the fingers have lifted: from then on, track the lowest the stream falls to, and a climb clearly above that
  //    is a new flick, however gradually it ramps up. While the fingers are still moving the stream never counts as
  //    fading, so its ups and downs stay one step.
  const GAP = { trackpad: 90, mouse: 160 }
  let g = { last: -1e9, dir: 0, used: false, gap: GAP.trackpad, hist: [] as number[], fading: 0, coasting: false, floor: Infinity, peak: 0 }
  const avg = (a: number[]) => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length)
  // the page glide: its own tween on the scroll position, so a new step aimed at the same place leaves it running,
  // and one aimed elsewhere replaces it, starting from wherever the page is
  const scroll = { y: 0 }
  let glideTween: gsap.core.Tween | null = null, glideY = -1
  const gliding = () => !!glideTween && glideTween.progress() < 1
  const glide = (y: number, delay: number) => {
    if (gliding() && glideY === y) return
    glideTween?.kill()
    if (Math.abs(scrollY - y) <= 2 && !gliding()) { glideTween = null; glideY = -1; return }
    scroll.y = scrollY; glideY = y
    glideTween = gsap.to(scroll, { y, delay: reduced ? 0 : delay, duration: reduced ? 0 : GLIDE.dur, ease: 'power3.out', onUpdate: () => scrollNow(scroll.y) })
  }

  // move to a section: one timeline; the page glides during it if the section is elsewhere on the page
  const go = (i: number, move = true) => {
    i = Math.max(0, Math.min(FREE, i))
    if (i === current) return
    const exitEnd = begin(i) ?? 0
    if (move) glide(yOf(i), exitEnd * GLIDE.at)
    if (performance.now() - g.last < g.gap) g.used = true   // the scroll that brought us here can't keep pushing the page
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
  const ours = () => current !== FREE || gliding() || deck.transitioning()   // whether page-scrolling input should be held still

  const onWheel = (e: WheelEvent) => {
    if (e.ctrlKey) return   // pinch-zoom
    const now = performance.now(), abs = Math.abs(e.deltaY), dir = Math.sign(e.deltaY)
    if (abs >= 2) {
      let fresh = now - g.last > g.gap || dir !== g.dir   // g.gap: set by the device that started this gesture
      if (!fresh) {
        g.hist.push(abs); if (g.hist.length > 8) g.hist.shift()
        if (g.hist.length === 8) {
          const recent = avg(g.hist.slice(5)), before = avg(g.hist.slice(0, 5))
          g.peak = Math.max(g.peak, recent)
          if (!g.coasting) {
            // momentum fades for longer, and further, than any slowdown while the fingers are still moving
            g.fading = recent < before * 0.85 ? g.fading + 1 : 0
            if (g.fading >= 6 && recent < g.peak * 0.6) { g.coasting = true; g.floor = recent }
          } else {
            g.floor = Math.min(g.floor, recent)
            if (recent > g.floor * 1.5 + 3) fresh = true                             // climbing clear of the momentum: a new flick
          }
        }
      }
      // a mouse wheel sends big whole-number notches (or lines, in Firefox); a trackpad sends small, often fractional deltas
      const mouse = e.deltaMode !== 0 || (Number.isInteger(e.deltaY) && abs >= 50)
      if (fresh) g = { last: now, dir, used: step(dir > 0 ? 1 : -1), gap: mouse ? GAP.mouse : GAP.trackpad, hist: [abs], fading: 0, coasting: false, floor: Infinity, peak: 0 }
      else g.last = now
    }
    if (g.used && ours()) { e.preventDefault(); e.stopPropagation() }   // the whole gesture is held; capture phase: Lenis never sees it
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
    if (y < h.offsetHeight * 0.5) go(0, false)
    else if (y < bottom - 2) { if (current === 0 || current === FREE) go(current === FREE ? ISSUE_COUNT : 1) }
    else go(FREE, false)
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
    goTo = null; glideTween?.kill(); tl?.kill()
    removeEventListener('wheel', onWheel, capture)
    removeEventListener('keydown', onKey)
    removeEventListener('touchstart', onTouchStart)
    removeEventListener('touchmove', onTouchMove)
    removeEventListener('touchend', onTouchEnd)
    removeEventListener('scroll', onScroll)
  }
}
