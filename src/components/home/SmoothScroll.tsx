'use client'

import { useEffect } from 'react'
import Lenis from 'lenis'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

let lenis: Lenis | null = null

// Scrolls to a page offset through Lenis when it's running, natively otherwise.
export function scrollToY(y: number, duration?: number) {
  if (lenis) lenis.scrollTo(y, duration ? { duration } : undefined)
  else window.scrollTo({ top: y })
}

// Lenis smooth scrolling driven by GSAP's ticker, so ScrollTrigger and Lenis agree on every frame.
export function SmoothScroll() {
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const instance = new Lenis({ anchors: true })
    lenis = instance
    instance.on('scroll', ScrollTrigger.update)
    const tick = (time: number) => instance.raf(time * 1000)
    gsap.ticker.add(tick)
    gsap.ticker.lagSmoothing(0)
    return () => {
      gsap.ticker.remove(tick)
      instance.destroy()
      lenis = null
    }
  }, [])
  return null
}
