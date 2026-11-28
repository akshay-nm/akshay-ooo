'use client'

import { useEffect, useRef } from 'react'
import { mountCanyon } from './canyonScene'

// Full-screen prototype: a canyon of metal sand.
export function CanyonLab() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const api = useRef<ReturnType<typeof mountCanyon> | null>(null)

  useEffect(() => {
    if (!canvas.current) return
    const s = mountCanyon(canvas.current)
    api.current = s
    return () => { s.dispose(); api.current = null }
  }, [])

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#07090F' }}>
      <canvas ref={canvas} style={{ width: '100%', height: '100%', display: 'block' }} />
      <button type="button" onClick={() => api.current?.replay()}
        className="absolute bottom-6 left-6 rounded-full border border-white/15 bg-white/5 px-4 py-2 font-mono text-xs text-white/80 hover:bg-white/10">
        Replay
      </button>
    </div>
  )
}
