'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import dynamic from 'next/dynamic'
import { ISSUES } from './content'
import { deck, issueOf } from './deck'

const FixesScene = dynamic(() => import('./scenes').then((m) => m.FixesScene), { ssr: false })

// idx: the issue on show; f: how far its story has played (0 broken .. 1 fixed); active: this section is current
export type FixProgress = { idx: number; f: number; active: boolean }
const N = ISSUES.length
export const stageOf = (f: number) => (f < 0.42 ? 0 : f < 0.74 ? 1 : 2)
// each issue plays on its own clock from the moment it becomes current: a beat on "broken", then the fix
const HOLD_MS = 1200, FIX_MS = 2600
const playF = (ms: number) => 0.15 + Math.min(1, Math.max(0, ms - HOLD_MS) / FIX_MS) * 0.71   // 0.15 broken .. 0.86 fixed

// "What I fix": one screen. Scroll steps change which issue is current (see deck.ts); each issue then plays
// broken -> fixing -> fixed by itself.
export function FixesSection() {
  const current = useSyncExternalStore(deck.subscribe, deck.get, () => 0)
  const progress = useRef<FixProgress>({ idx: 0, f: 0.15, active: false })
  const [view, setView] = useState({ idx: 0, stage: 0 })

  useEffect(() => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    const tick = () => {
      raf = requestAnimationFrame(tick)
      const cur = deck.get(), issue = issueOf(cur)
      const p = progress.current
      if (issue !== null) {
        p.idx = issue; p.active = true
        p.f = reduce ? 1 : playF(performance.now() - deck.since())
      } else p.active = false   // keep showing the last issue as the section leaves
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
            <div className="glass fix-panel" data-stage={view.stage}>
              <div key={view.idx} className="fix-swap">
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
