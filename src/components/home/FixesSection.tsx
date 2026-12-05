'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import dynamic from 'next/dynamic'
import { ISSUES } from './content'
import { deck, issueOf } from './deck'

const FixesScene = dynamic(() => import('./scenes').then((m) => m.FixesScene), { ssr: false })

// idx: the issue whose content is showing; f: how far its story has played (0.15 broken .. 0.86 fixed);
// section: how present the whole section is; present: how present that issue's content is (both from the deck's
// transition clock, 0..1)
export type FixProgress = { idx: number; f: number; section: number; present: number }
const N = ISSUES.length
export const stageOf = (f: number) => (f < 0.42 ? 0 : f < 0.74 ? 1 : 2)
// each issue plays on its own clock once its transition has finished: a beat on "broken", then the fix
const HOLD_MS = 1200, FIX_MS = 2600
const playF = (ms: number) => 0.15 + Math.min(1, Math.max(0, ms - HOLD_MS) / FIX_MS) * 0.71
const LIFT = 16   // px the panel text travels as it leaves and arrives

// "What I fix": one screen. Scroll steps change which issue is current (see deck.ts); every change is one timed
// transition (the old issue leaves, the new one arrives), then the issue plays broken -> fixing -> fixed by itself.
export function FixesSection() {
  const current = useSyncExternalStore(deck.subscribe, deck.get, () => 0)
  const progress = useRef<FixProgress>({ idx: 0, f: 0.15, section: 0, present: 0 })
  const panel = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const [view, setView] = useState({ idx: 0, stage: 0 })

  useEffect(() => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    const tick = () => {
      raf = requestAnimationFrame(tick)
      const p = progress.current, iss = deck.issue(), section = deck.group('fixes')
      p.idx = iss.idx; p.section = section; p.present = iss.p
      // the issue's story runs on its own clock once it has arrived; a leaving issue holds where it was
      if (issueOf(deck.get()) === iss.idx && (iss.entering || !deck.transitioning())) p.f = reduce ? 1 : playF(performance.now() - deck.since())
      // the panel: the whole card comes and goes with the section; its text with the issue, rising in from below when
      // moving down the page and dropping in from above when moving up (and leaving the opposite way)
      if (panel.current) {
        panel.current.style.opacity = String(section)
        panel.current.style.transform = `translateY(${(1 - section) * LIFT * 1.5}px)`
      }
      if (content.current) {
        content.current.style.opacity = String(iss.p)
        content.current.style.transform = `translateY(${(1 - iss.p) * LIFT * (iss.entering ? iss.dir : -iss.dir)}px)`
      }
      const stage = stageOf(p.f)
      setView((v) => (v.idx === p.idx && v.stage === stage ? v : { idx: p.idx, stage }))
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [])

  const it = ISSUES[view.idx]
  const lastFixed = view.idx === N - 1 && view.stage === 2
  return (
    <section className="fixes" aria-label="What I fix">
      <div className="fixes-sticky">
        <div className="fixes-stage" aria-hidden="true">
          <FixesScene progress={progress} />
        </div>
        <div className="fixes-copy gutter">
          <div className="wrap">
            <div className="glass fix-panel" data-stage={view.stage} ref={panel} style={{ opacity: 0 }}>
              <div ref={content}>
                <p className="label">What I fix · {String(view.idx + 1).padStart(2, '0')} / {String(N).padStart(2, '0')}</p>
                <h2>{it.title}</h2>
                <p className="fix-row sym"><b>Symptom</b><span>{it.sym}</span></p>
                <p className="fix-row fx"><b>Fix</b><span>{it.fix}</span></p>
                <span className="fix-chip">{it.chip}</span>
              </div>
              <ol className="fix-dots">
                {ISSUES.map((issue, i) => (
                  <li key={issue.title} className={i === view.idx ? 'on' : i < view.idx || (i === view.idx && view.stage === 2) ? 'done' : ''}>
                    <button type="button" aria-label={`Show issue ${i + 1}: ${issue.title}`} onClick={() => deck.go(i + 1)} />
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
        <p className="fix-hint" style={{ opacity: issueOf(current) === null || lastFixed ? 0 : 1 }}>scroll for the next one ↓</p>
      </div>
    </section>
  )
}
