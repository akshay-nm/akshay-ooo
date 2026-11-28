'use client'

import { useEffect, useRef, useState } from 'react'
import { mountSurfaces } from './surfacesScene'

// Full-screen prototype: several 3D surfaces drawn with the same sand.
export function SurfacesLab() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const api = useRef<ReturnType<typeof mountSurfaces> | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!canvas.current) return
    const s = mountSurfaces(canvas.current, setError)
    api.current = s
    return () => { s.dispose(); api.current = null }
  }, [])

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#07090F' }}>
      <canvas ref={canvas} style={{ width: '100%', height: '100%', display: 'block' }} />
      {error && <p className="absolute left-6 top-6 font-mono text-xs text-red-300">{error}</p>}
      <button type="button" onClick={() => api.current?.replay()}
        className="absolute bottom-6 left-6 rounded-full border border-white/15 bg-white/5 px-4 py-2 font-mono text-xs text-white/80 hover:bg-white/10">
        Replay
      </button>
    </div>
  )
}
