'use client'

import { useEffect, useRef, useState } from 'react'
import { mountAvatar } from './avatarScene'

// Full-screen prototype: the avatar as a metal-sand sculpture.
export function AvatarLab() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const api = useRef<ReturnType<typeof mountAvatar> | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!canvas.current) return
    const s = mountAvatar(canvas.current, setError)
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
