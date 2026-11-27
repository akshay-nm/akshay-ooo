'use client'

import { useRef, useState } from 'react'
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

  const jump = (i: number) => {
    const el = section.current
    if (!el) return
    const total = el.offsetHeight - innerHeight
    scrollToY(el.offsetTop + (total * (i + 0.85)) / N)
  }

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
