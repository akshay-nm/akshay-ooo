'use client'

import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useGSAP } from '@gsap/react'
import { ISSUES } from './content'
import { scrollToY } from './SmoothScroll'

gsap.registerPlugin(ScrollTrigger, useGSAP)

const FixesScene = dynamic(() => import('./scenes').then((m) => m.FixesScene), { ssr: false })

export type FixProgress = { idx: number; f: number }
const N = ISSUES.length
export const stageOf = (f: number) => (f < 0.42 ? 0 : f < 0.74 ? 1 : 2)
const REST = 0.85 // where each issue settles: fixed, with its illustration still on screen

// A pinned section: scrolling through it walks five issues from broken to fixed.
export function FixesSection() {
  const section = useRef<HTMLElement>(null)
  const progress = useRef<FixProgress>({ idx: 0, f: 0 })
  const [view, setView] = useState({ idx: 0, stage: 0 })

  useGSAP(() => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    ScrollTrigger.create({
      trigger: section.current,
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: (self) => {
        const p = self.progress * N
        const idx = Math.min(N - 1, Math.floor(p))
        const f = reduce ? 1 : Math.min(1, p - idx)
        progress.current = { idx, f }
        const stage = stageOf(f)
        setView((v) => (v.idx === idx && v.stage === stage ? v : { idx, stage }))
      },
    })
  }, { scope: section })

  const stepY = (el: HTMLElement, i: number) => el.offsetTop + ((el.offsetHeight - innerHeight) * (i + REST)) / N
  const jump = (i: number) => { if (section.current) scrollToY(stepY(section.current, i)) }

  // Steps: from the top of the hero through each issue, each wheel flick, key press or swipe moves one stop.
  // Input during a glide queues up: press down twice and it glides straight on to the issue after next.
  // Past the first or last issue, input falls through to normal scrolling so you can leave.
  useEffect(() => {
    const GLIDE = 1                                   // seconds per step
    let goal = 0, glideEnd = 0, touchY: number | null = null
    let lastWheel = 0, lastAbs = 0, wheelStepped = false
    const gliding = () => performance.now() < glideEnd
    // stops: the top of the hero, then each issue
    const stops = (el: HTMLElement) => [0, ...ISSUES.map((_, i) => stepY(el, i))]
    // the next stop in a direction, from where the glide is headed (or where the page is); null when that leaves the stops
    const next = (dir: 1 | -1) => {
      const el = section.current
      if (!el) return null
      const ys = stops(el)
      let from = goal
      if (!gliding()) {
        const y = scrollY
        if (y > el.offsetTop + el.offsetHeight - innerHeight + 2) return null   // below the section: scroll normally
        const above = ys.findIndex((v) => v >= y - 2)
        from = dir > 0 ? ys.filter((v) => v <= y + 2).length - 1 : above === -1 ? ys.length : above
      }
      const i = from + dir
      return i >= 0 && i < ys.length ? i : null
    }
    // true when the input was used: it started or extended a glide, or arrived mid-glide
    const step = (dir: 1 | -1) => {
      const i = next(dir), el = section.current
      if (i === null || !el) return gliding()
      goal = i; glideEnd = performance.now() + GLIDE * 1000
      scrollToY(stops(el)[i], GLIDE)                                   // Lenis bends the running glide toward the new goal
      return true
    }
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) < 2 || e.ctrlKey) return
      const now = performance.now(), abs = Math.abs(e.deltaY)
      // a trackpad flick is a stream of decaying deltas; a pause or a rising delta starts a new flick
      const fresh = now - lastWheel > 150 || abs > lastAbs * 1.3 + 4
      lastWheel = now; lastAbs = abs
      if (fresh) wheelStepped = step(e.deltaY > 0 ? 1 : -1)
      if (wheelStepped) { e.preventDefault(); e.stopPropagation() }    // the flick's tail doesn't scroll the page
    }
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]')) return
      const dir = e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey) ? 1
        : e.key === 'ArrowUp' || e.key === 'PageUp' || (e.key === ' ' && e.shiftKey) ? -1 : 0
      if (!dir) return
      // holding a key is one press: auto-repeats don't step, but still don't let the page creep
      if (e.repeat ? gliding() || next(dir) !== null : step(dir)) e.preventDefault()
    }
    const onTouchStart = (e: TouchEvent) => { touchY = e.touches[0].clientY }
    const onTouchMove = (e: TouchEvent) => {
      if (touchY === null) return
      const dy = touchY - e.touches[0].clientY
      if (gliding() || next(dy > 0 ? 1 : -1) !== null) e.preventDefault()   // hold the page still; the step happens on release
    }
    const onTouchEnd = (e: TouchEvent) => {
      if (touchY === null) return
      const dy = touchY - e.changedTouches[0].clientY
      touchY = null
      if (Math.abs(dy) > 30) step(dy > 0 ? 1 : -1)
    }
    const capture = { passive: false, capture: true } // capture: runs before Lenis sees the wheel
    addEventListener('wheel', onWheel, capture)
    addEventListener('keydown', onKey)
    addEventListener('touchstart', onTouchStart, { passive: true })
    addEventListener('touchmove', onTouchMove, { passive: false })
    addEventListener('touchend', onTouchEnd)
    return () => {
      removeEventListener('wheel', onWheel, capture)
      removeEventListener('keydown', onKey)
      removeEventListener('touchstart', onTouchStart)
      removeEventListener('touchmove', onTouchMove)
      removeEventListener('touchend', onTouchEnd)
    }
  }, [])

  const it = ISSUES[view.idx]
  return (
    <section className="fixes" ref={section} aria-label="What I fix">
      <div className="fixes-sticky">
        <div className="fixes-stage" aria-hidden="true">
          <FixesScene progress={progress} />
        </div>
        <div className="fixes-copy gutter">
          <div className="wrap">
            <div className="glass fix-panel" data-stage={view.stage}>
              <p className="label">What I fix · {String(view.idx + 1).padStart(2, '0')} / {String(N).padStart(2, '0')}</p>
              <h2>{it.title}</h2>
              <p className="fix-row sym"><b>Symptom</b><span>{it.sym}</span></p>
              <p className="fix-row fx"><b>Fix</b><span>{it.fix}</span></p>
              <span className="fix-chip">{it.chip}</span>
              <ol className="fix-dots">
                {ISSUES.map((issue, i) => (
                  <li key={issue.title} className={i === view.idx ? 'on' : i < view.idx || (i === view.idx && view.stage === 2) ? 'done' : ''}>
                    <button type="button" aria-label={`Show issue ${i + 1}: ${issue.title}`} onClick={() => jump(i)} />
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
        <p className="fix-hint" style={{ opacity: view.idx === N - 1 && view.stage === 2 ? 0 : 1 }}>scroll to fix the next one ↓</p>
      </div>
    </section>
  )
}
