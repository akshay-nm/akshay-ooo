import type { Metadata } from 'next'
import Link from 'next/link'
import { Bricolage_Grotesque, IBM_Plex_Sans, JetBrains_Mono } from 'next/font/google'
import { FixesSection } from '@/components/home/FixesSection'
import { HeroStage } from '@/components/home/HeroStage'
import { HeroStory } from '@/components/home/HeroStory'
import { HomeEffects } from '@/components/home/HomeEffects'
import { SmoothScroll } from '@/components/home/SmoothScroll'
import { SectionDeck } from '@/components/home/SectionDeck'
import { EMAIL, LOG_NOW, LOG_THEN, PAIRS, PRINCIPLES, SERVICES, SHIFT, TICKER_EVENTS, WORK } from '@/components/home/content'
import './home.css'

const display = Bricolage_Grotesque({ subsets: ['latin'], axes: ['opsz', 'wdth'], variable: '--font-display' })
const body = IBM_Plex_Sans({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-body' })
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-code' })

export const metadata: Metadata = {
  title: 'Akshay Kumar · Full-stack engineer',
  description:
    'Full-stack engineer for SaaS teams. Web apps planned from intent, AI-driven development kept on track, and no awkward surprises in production.',
}

const mailto = `mailto:${EMAIL}?subject=Project%20enquiry`

export default function Home() {
  return (
    <div className={`home ${display.variable} ${body.variable} ${mono.variable}`}>
      <header className="hero">
        <HeroStage />
        <div className="hero-scrim" />
        <div className="hero-inner gutter">
          <div className="wrap hero-col">
            <div className="bar">
              <Link className="mark" href="/">akshay<span>.</span>ooo</Link>
              <nav aria-label="Main">
                <a href="#work">Work</a>
                <a href="#services">Services</a>
                <a href="#proof">Method</a>
                <Link href="/dev-log">Dev log</Link>
                <a href="#contact">Contact</a>
              </nav>
            </div>
            <div className="hero-copy">
              <p className="label">Full-stack engineer · SaaS &amp; AI-driven development</p>
              <h1>
                <span className="ln"><span>No <span className="scramble" id="scramble" data-word="awkward">awkward</span></span></span>
                <span className="ln"><span className="grad">surprises in your SaaS.</span></span>
              </h1>
              <p className="motto">Plan so you don&apos;t have to work so much.</p>
              <p className="lede">
                I design web apps from intent, draw clear boundaries before writing code, and keep AI-driven workflows
                on track. You get software that checks its own work.
              </p>
              <div className="ctas">
                <a className="btn primary magnetic" href={mailto}>Email me about a project</a>
                <a className="btn" href="#work">See the work</a>
              </div>
              <HeroStory />
            </div>
          </div>
        </div>
      </header>

      <div className="ticker" aria-hidden="true">
        <div className="ticker-track">
          {[...TICKER_EVENTS, ...TICKER_EVENTS].map((e, i) => <span key={i}><b>✓</b> {e}</span>)}
        </div>
      </div>

      <FixesSection />

      <main className="gutter">
        <div className="wrap">
          <section className="reveal">
            <div className="head">
              <p className="label">The shift</p>
              <h2>Moving fast no longer means breaking things.</h2>
              <p>
                Discipline used to be a grind. Now it&apos;s a choice. Most software in use today was built under pressure
                to ship updates fast. Planning and research took weeks, so they got cut, and every rushed release added
                bugs and tech debt that better planning would have avoided. With AI, planning, research and tests take
                hours instead of weeks. Doing it properly is a decision, and I make it on every project.
              </p>
            </div>
            <div className="glass shift tilt" role="table" aria-label="Then and now">
              <div className="shift-row shift-headrow" role="row">
                <span className="label" role="columnheader">Practice</span>
                <span className="label" role="columnheader">Then · hands tied</span>
                <span className="label" role="columnheader">Now · a choice</span>
              </div>
              {SHIFT.map(([practice, then, now]) => (
                <div className="shift-row" role="row" key={practice}>
                  <b role="cell">{practice}</b>
                  <span className="then" role="cell">{then}</span>
                  <span className="now" role="cell">{now}</span>
                </div>
              ))}
            </div>
            <div className="logs">
              <div className="glass log broken tilt"><div className="scroll">
                <h3>git log · then</h3>
                <p className="meta">a typical rushed release</p>
                <ol>{LOG_THEN.map(([h, m]) => <li key={h}><span className="t">{h}</span><span className="bad">{m}</span></li>)}</ol>
              </div></div>
              <div className="glass log tilt"><div className="scroll">
                <h3>git log · now</h3>
                <p className="meta">the same feature, planned first</p>
                <ol>{LOG_NOW.map(([h, m]) => <li key={h}><span className="t">{h}</span><span className="e">{m}</span></li>)}</ol>
              </div></div>
            </div>
          </section>

          <section className="reveal" id="services">
            <div className="head">
              <p className="label">Services</p>
              <h2>Three ways I help</h2>
              <p>Each one starts with a plan you can read, and ends with something that proves it works.</p>
            </div>
            <div className="services">
              {SERVICES.map((s) => (
                <div className="glass svc tilt" key={s.title}>
                  <span className="idx">{s.tag}</span>
                  <h3>{s.title}</h3>
                  <span className="ev">{s.event}</span>
                  <ul>{s.points.map((p) => <li key={p}>{p}</li>)}</ul>
                </div>
              ))}
            </div>
          </section>

          <section className="reveal" id="proof">
            <div className="head">
              <p className="label">Method</p>
              <h2>Every intent leaves an event</h2>
              <p>
                Double-entry thinking applied to software. Each thing your product promises is matched by a recorded
                event that proves it happened. It&apos;s what the system at the top of the page is doing, live.
              </p>
            </div>
            <div className="glass pairs">
              <table>
                <thead><tr><th>Intent</th><th>Event that proves it</th><th>Check</th></tr></thead>
                <tbody>
                  {PAIRS.map(([intent, event, how]) => (
                    <tr key={intent}>
                      <td className="intent">{intent}</td>
                      <td className="event">{event}<small>{how}</small></td>
                      <td className="check"><span className="tick" aria-label="verified">✓</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="verdict">
                <span className="note">intents 5 · events 5 · unmatched 0</span>
                <span className="stamp" id="stamp">Verified</span>
              </div>
            </div>
            <div className="principles">
              {PRINCIPLES.map(([t, d]) => <div className="glass tilt" key={t}><b>{t}</b><span>{d}</span></div>)}
            </div>
          </section>

          <section className="reveal work" id="work">
            <div className="head">
              <p className="label">Work</p>
              <h2>Recent work</h2>
              <p>Each project as the events that happened. Open one for the full case study.</p>
            </div>
            <div className="logs">
              {WORK.map((w) => (
                <Link className="glass log tilt" href={`/work/${w.slug}`} key={w.slug}><div className="scroll">
                  <h3>{w.name}</h3>
                  <p className="meta">{w.meta}</p>
                  <ol>{w.events.map(([t, e]) => <li key={e}><span className="t">{t}</span><span className="e">{e}</span></li>)}</ol>
                  <span className="more">Read the case study →</span>
                </div></Link>
              ))}
            </div>
          </section>

          <section className="reveal" id="contact">
            <div className="glass cta">
              <p className="label">Next step</p>
              <h2>Tell me what your product needs to do.</h2>
              <p className="lede">I&apos;ll reply with a plan: the boundaries, the risks, and how we&apos;ll know it works.</p>
              <div className="ctas">
                <a className="btn primary magnetic" href={mailto}>Email me about a project</a>
                <a className="btn" href="https://github.com/akshay-nm" target="_blank" rel="noopener noreferrer">GitHub</a>
                <a className="btn" href="https://linkedin.com/in/akshay-nm" target="_blank" rel="noopener noreferrer">LinkedIn</a>
              </div>
              <p className="email">{EMAIL}</p>
            </div>
          </section>
          <footer className="foot">
            Prefer a shell? Press <kbd>~</kbd> or <Link href="/terminal">open the terminal</Link>.
          </footer>
        </div>
      </main>

      <div className="mini-term" id="mini-term" hidden role="dialog" aria-label="Terminal">
        <div className="out" id="mini-term-out">akshay.ooo terminal. try: help, work, services, contact, open, exit</div>
        <form id="mini-term-form"><span>$</span><input id="mini-term-in" autoComplete="off" spellCheck={false} aria-label="Command" /></form>
      </div>
      <HomeEffects />
      <SmoothScroll />
      <SectionDeck />
    </div>
  )
}
