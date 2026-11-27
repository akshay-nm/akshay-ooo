'use client'

import { useEffect } from 'react'

const GLYPHS = '!<>-_\\/[]{}=+*^?#01'
const TERMINAL_REPLIES: Record<string, string> = {
  help: 'commands: work, services, contact, open, exit',
  work: 'entendre (2023–2025), poplink (2022). scroll to "Recent work".',
  services: 'web apps · ai-driven dev on track · saas with no awkward moments',
  contact: 'email is at the bottom of the page.',
}

// Small DOM behaviours over the server-rendered home page. Everything works without them.
export function HomeEffects() {
  useEffect(() => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const fine = matchMedia('(pointer: fine)').matches
    const cleanups: Array<() => void> = []
    const on = <K extends keyof HTMLElementEventMap>(el: HTMLElement | Window, type: K, fn: (e: HTMLElementEventMap[K]) => void) => {
      el.addEventListener(type, fn as EventListener)
      cleanups.push(() => el.removeEventListener(type, fn as EventListener))
    }

    // scramble "awkward", then strike it
    const sc = document.getElementById('scramble')
    if (sc) {
      const word = sc.dataset.word ?? sc.textContent ?? ''
      if (reduce) sc.classList.add('struck')
      else {
        let frame = 0
        const total = 34
        const id = setInterval(() => {
          frame++
          sc.textContent = [...word].map((c, i) => (frame > (total * (i + 1)) / word.length ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0])).join('')
          if (frame >= total) {
            clearInterval(id)
            sc.textContent = word
            setTimeout(() => sc.classList.add('struck'), 150)
          }
        }, 38)
        cleanups.push(() => clearInterval(id))
      }
    }

    // glass panels: cursor spotlight + tilt
    document.querySelectorAll<HTMLElement>('.home .glass').forEach((el) => {
      on(el, 'pointermove', (e) => {
        const r = el.getBoundingClientRect()
        const x = e.clientX - r.left
        const y = e.clientY - r.top
        el.style.setProperty('--mx', `${x}px`)
        el.style.setProperty('--my', `${y}px`)
        if (fine && !reduce && el.classList.contains('tilt')) {
          el.style.transform = `perspective(900px) rotateX(${(y / r.height - 0.5) * -6}deg) rotateY(${(x / r.width - 0.5) * 8}deg)`
        }
      })
      on(el, 'pointerleave', () => { el.style.transform = '' })
    })

    // magnetic buttons
    if (fine && !reduce) {
      document.querySelectorAll<HTMLElement>('.home .magnetic').forEach((b) => {
        on(b, 'pointermove', (e) => {
          const r = b.getBoundingClientRect()
          b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.25}px, ${(e.clientY - r.top - r.height / 2) * 0.35}px)`
        })
        on(b, 'pointerleave', () => { b.style.transform = '' })
      })
    }

    // reveal sections below the fold, tick the proof table when it shows
    const rows = [...document.querySelectorAll<HTMLElement>('#proof tbody tr')]
    const stamp = document.getElementById('stamp')
    const runProof = () => {
      rows.forEach((r, i) => setTimeout(() => r.classList.add('ok'), reduce ? 0 : 160 * i))
      setTimeout(() => stamp?.classList.add('on'), reduce ? 0 : 160 * rows.length + 120)
    }
    if (!reduce && 'IntersectionObserver' in window) {
      const sections = document.querySelectorAll<HTMLElement>('.home .reveal')
      sections.forEach((s) => { if (s.getBoundingClientRect().top > innerHeight) s.classList.add('pre') })
      const io = new IntersectionObserver((entries) => entries.forEach((e) => {
        if (!e.isIntersecting) return
        io.unobserve(e.target)
        e.target.classList.remove('pre')
        if (e.target.id === 'proof') setTimeout(runProof, 300)
      }), { threshold: 0.15 })
      sections.forEach((s) => io.observe(s))
      cleanups.push(() => io.disconnect())
    } else runProof()

    // "~" opens a mini terminal; "open" goes to the full one
    const term = document.getElementById('mini-term')
    const out = document.getElementById('mini-term-out')
    const input = document.getElementById('mini-term-in') as HTMLInputElement | null
    const form = document.getElementById('mini-term-form')
    if (term && out && input && form) {
      const toggle = (open: boolean) => { term.hidden = !open; if (open) input.focus() }
      on(window, 'keydown', (e) => {
        const target = e.target as HTMLElement
        const typing = target !== input && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
        if ((e.key === '~' || e.key === '`') && target !== input && !typing) { e.preventDefault(); toggle(term.hidden) }
        else if (e.key === 'Escape' && !term.hidden) toggle(false)
      })
      on(form, 'submit', (e) => {
        e.preventDefault()
        const cmd = input.value.trim().toLowerCase()
        input.value = ''
        if (!cmd) return
        if (cmd === 'exit') return toggle(false)
        if (cmd === 'open') { window.location.href = '/terminal'; return }
        out.textContent += `\n$ ${cmd}\n${TERMINAL_REPLIES[cmd] ?? 'command not found. try help'}`
        out.scrollTop = out.scrollHeight
      })
    }

    return () => cleanups.forEach((c) => c())
  }, [])

  return null
}
