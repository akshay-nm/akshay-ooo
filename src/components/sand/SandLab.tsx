'use client'

import { useEffect, useRef, useState } from 'react'
import { mountSand } from './sandScene'

// Full-screen prototype of the metal-sand hero, with controls to replay and to preview what scrolling away does.
export function SandLab() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const api = useRef<ReturnType<typeof mountSand> | null>(null)
  const [crumbled, setCrumbled] = useState(false)

  useEffect(() => {
    if (!canvas.current) return
    const s = mountSand(canvas.current)
    api.current = s
    return () => { s.dispose(); api.current = null }
  }, [])

  const btn = 'rounded-full border border-white/15 bg-white/5 px-4 py-2 font-mono text-xs text-white/80 hover:bg-white/10'
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#07090F' }}>
      <canvas ref={canvas} style={{ width: '100%', height: '100%', display: 'block' }} />
      <div style={{ position: 'absolute', left: 24, bottom: 24, display: 'flex', gap: 8 }}>
        <button type="button" className={btn} onClick={() => { api.current?.replay(); setCrumbled(false) }}>Replay</button>
        <button type="button" className={btn} onClick={() => { api.current?.crumble(!crumbled); setCrumbled(!crumbled) }}>
          {crumbled ? 'Restore' : 'Crumble (scroll away)'}
        </button>
      </div>
      <p style={{ position: 'absolute', left: 24, top: 20, maxWidth: 420 }} className="font-mono text-xs leading-relaxed text-white/50">
        Sand lab, on a loop: plan (furrows rake in), moulds lower, wind pours the mounds in, moulds lift, events run the furrows, casts crumble back into mounds, furrows smooth over. Move the cursor to rake the loose sand.
      </p>
    </div>
  )
}
