'use client'

import { useEffect, useRef, useState } from 'react'
import { HeroStory } from '../home/HeroStory'
import { mountSandHero } from './heroScene'

// The sand hero on its own, with the real story UI (phase chips, counters, Replay) and a toggle to preview scrolling away.
export function HeroLab() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const labels = useRef<HTMLDivElement>(null)
  const api = useRef<ReturnType<typeof mountSandHero> | null>(null)
  const [away, setAway] = useState(false)

  useEffect(() => {
    if (!canvas.current || !labels.current) return
    const s = mountSandHero(canvas.current, labels.current, { reduce: matchMedia('(prefers-reduced-motion: reduce)').matches })
    api.current = s
    return () => { s.dispose(); api.current = null }
  }, [])

  return (
    <div className="home" style={{ position: 'fixed', inset: 0, background: '#07090F' }}>
      <canvas ref={canvas} style={{ width: '100%', height: '100%', display: 'block', cursor: 'crosshair' }} />
      <div ref={labels} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }} />
      <div style={{ position: 'absolute', left: 32, bottom: 32, maxWidth: 520 }}>
        <HeroStory />
        <button type="button" onClick={() => { api.current?.setScroll(away ? 0 : 1); setAway(!away) }}
          className="mt-4 rounded-full border border-white/15 bg-white/5 px-4 py-2 font-mono text-xs text-white/80 hover:bg-white/10">
          {away ? 'Scroll back' : 'Scroll away'}
        </button>
      </div>
    </div>
  )
}
