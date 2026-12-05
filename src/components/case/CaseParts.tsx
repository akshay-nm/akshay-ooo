// Building blocks for case study pages, in the home page's design. Each case study tells the same story as its card on
// the home page (situation, problem, what I did, outcome), then goes deeper.
import Link from 'next/link'
import type { ReactNode } from 'react'
import { EMAIL } from '@/components/home/content'

const mailto = `mailto:${EMAIL}?subject=Project%20enquiry`

export function SiteHeader() {
  return (
    <header className="case-top gutter">
      <div className="wrap bar">
        <Link className="mark" href="/">akshay<span>.</span>ooo</Link>
        <nav aria-label="Main">
          <Link href="/#work">Work</Link>
          <Link href="/#services">Services</Link>
          <Link href="/#proof">Method</Link>
          <Link href="/dev-log">Dev log</Link>
          <a className="btn primary small" href={mailto}>Work with me</a>
        </nav>
      </div>
    </header>
  )
}

export function CaseHeader({ years, name, href, lede, meta }: {
  years: string; name: string; href?: string; lede: string; meta: Array<[string, string]>
}) {
  return (
    <header className="case-head">
      <p className="label">Case study · {years}</p>
      <h1>{href ? <a href={href} target="_blank" rel="noopener noreferrer">{name}</a> : name}</h1>
      <p className="lede">{lede}</p>
      <dl className="case-meta">
        {meta.map(([k, v]) => <div key={k}><dt className="label">{k}</dt><dd>{v}</dd></div>)}
      </dl>
    </header>
  )
}

// the short version, for people who won't scroll: the same four beats as the home page card
export function ShortVersion({ situation, problem, did, outcome }: { situation: ReactNode; problem: ReactNode; did: ReactNode; outcome: ReactNode }) {
  return (
    <section className="case-short" aria-label="The short version">
      <p className="label">The short version</p>
      <div className="beats">
        <div><b>The situation</b><div>{situation}</div></div>
        <div><b>The problem</b><div>{problem}</div></div>
        <div><b>What I did</b><div>{did}</div></div>
        <div className="outcome"><b>The outcome</b><div>{outcome}</div></div>
      </div>
    </section>
  )
}

export function Quote({ text, name, role }: { text: string; name: string; role: string }) {
  return (
    <figure className="case-quote">
      <blockquote>&ldquo;{text}&rdquo;</blockquote>
      <figcaption><b>{name}</b>, {role}</figcaption>
    </figure>
  )
}

// a deep dive: what was wrong, what I built, why it matters, and a working demo
export function Highlight({ n, title, problem, built, matters, children }: {
  n: number; title: string; problem: ReactNode; built: ReactNode; matters: ReactNode; children?: ReactNode
}) {
  return (
    <section className="case-highlight">
      <p className="label">Highlight {String(n).padStart(2, '0')}</p>
      <h2>{title}</h2>
      <div className="pbm">
        <p><b>The problem.</b> {problem}</p>
        <p><b>What I built.</b> {built}</p>
        <p><b>Why it matters.</b> {matters}</p>
      </div>
      {children && <div className="demo">{children}</div>}
    </section>
  )
}

// everything else that shipped: one line each; items with a demo open up to show it
export function AlsoShipped({ items }: { items: Array<{ title: string; line: string; demo?: ReactNode }> }) {
  return (
    <section className="case-also">
      <p className="label">Also shipped</p>
      <ul>
        {items.map((it) => (
          <li key={it.title}>
            {it.demo ? (
              <details>
                <summary><b>{it.title}</b> <span>{it.line}</span> <i>See it</i></summary>
                <div className="demo">{it.demo}</div>
              </details>
            ) : (
              <div className="row"><b>{it.title}</b> <span>{it.line}</span></div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

export function CaseEnd({ next }: { next: { href: string; name: string; label: string } }) {
  return (
    <>
      <nav className="case-next" aria-label="Next case study">
        <Link href={next.href}><span className="label">{next.label}</span><b>{next.name} →</b></Link>
      </nav>
      <section className="glass cta case-cta">
        <p className="label">Next step</p>
        <h2>Want this kind of work on your product?</h2>
        <p className="lede">Tell me what it needs to do. I&apos;ll reply with a plan: the boundaries, the risks, and how we&apos;ll know it works.</p>
        <div className="actions"><a className="btn primary" href={mailto}>Work with me</a></div>
      </section>
    </>
  )
}
