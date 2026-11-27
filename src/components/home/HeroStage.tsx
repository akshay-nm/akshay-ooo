'use client'

import dynamic from 'next/dynamic'

// three.js only loads in the browser, after the server-rendered copy is already readable.
const HeroScene = dynamic(() => import('./scenes').then((m) => m.HeroScene), { ssr: false })

export function HeroStage() {
  return (
    <div className="hero-scene" aria-hidden="true">
      <HeroScene />
    </div>
  )
}
