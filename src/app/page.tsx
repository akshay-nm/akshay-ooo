import type { Metadata } from 'next'
import Link from 'next/link'
import { Bricolage_Grotesque, IBM_Plex_Sans, JetBrains_Mono } from 'next/font/google'
import './home.css'

const display = Bricolage_Grotesque({ subsets: ['latin'], axes: ['opsz', 'wdth'], variable: '--font-display' })
const body = IBM_Plex_Sans({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-body' })
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-code' })

export const metadata: Metadata = {
  title: 'Akshay Kumar · Full-stack engineer',
  description:
    'Full-stack engineer for SaaS teams. Web apps planned from intent, AI-driven development kept on track, and no awkward surprises in production.',
}

const EMAIL = 'akshay.nm92@gmail.com'

const services = [
  {
    title: 'Web apps, from intent to production',
    event: 'IntentCaptured → AppShipped',
    points: ['Full-stack: React/Next.js, Node, TypeScript', 'Domain model and boundaries agreed first', 'Tests written before the code'],
  },
  {
    title: 'AI-driven development, kept on track',
    event: 'PlanApproved → ChangeVerified',
    points: ['Workflows where AI builds fast without drifting', 'Plans, guardrails and review checkpoints', 'Your team keeps control of the design'],
  },
  {
    title: 'A SaaS with no awkward moments',
    event: 'RiskFound → RiskRemoved',
    points: ['Billing, background jobs, migrations, deploys', 'The parts that break in front of customers, made boring', 'One accountable person who owns the outcome'],
  },
]

const shift = [
  ['Planning & research', 'Took weeks, so it was skipped to hit the release', 'Takes hours, so every change starts with a plan'],
  ['Tests', '"You should write tests," said in public, skipped in private', 'Written first, for every change, without the grind'],
  ['Commit hygiene', 'Rare. "wip", "fix", "fix again"', 'Small, single-purpose commits that explain why'],
  ['The result', 'Speed paid for with bugs and tech debt', 'Speed without the debt'],
]

const pairs = [
  ['Charge each customer exactly once', 'PaymentCaptured', 'idempotency key on every charge'],
  ["Never lose a user's upload", 'FileStored', 'checksum verified before success is shown'],
  ['Ship AI-written code safely', 'PlanApproved → TestsPassed', 'no merge without both'],
  ['Deploy without downtime', 'MigrationApplied', 'reversible, tested on a copy first'],
  ['Tell users when a job fails', 'JobFailed → UserNotified', 'no silent failures'],
]

const work = [
  {
    slug: 'entendre',
    name: 'Entendre Finance',
    meta: 'full-stack engineer · 2023–2025',
    events: [['2023', 'JoinedPreLaunch'], ['····', 'RulesEngineUIShipped'], ['····', 'BackgroundJobsOwned'], ['····', 'StripeBillingLive'], ['2025', 'ReportingOwned']],
  },
  {
    slug: 'poplink',
    name: 'Poplink Ads',
    meta: 'founding engineer · 2022',
    events: [['2022', 'ProductStarted'], ['····', 'ContentAnalysisBuilt'], ['····', 'ContextualTargetingLive'], ['····', 'CookieFreeOverlaysShipped']],
  },
]

function Contract({ label }: { label: string }) {
  return (
    <div className="contract" aria-hidden="true">
      <span>{label}</span>
    </div>
  )
}

export default function Home() {
  return (
    <div className={`home ${display.variable} ${body.variable} ${mono.variable}`}>
      <div className="wrap">
        <header className="bar">
          <Link href="/" className="mark">
            akshay<span>.</span>ooo
          </Link>
          <nav aria-label="Main">
            <Link href="/work">Work</Link>
            <Link href="/about">About</Link>
            <Link href="/dev-log">Dev log</Link>
            <Link href="/learning">Learning</Link>
            <Link href="/terminal">Terminal</Link>
          </nav>
        </header>

        <section className="ctx hero">
          <span className="tab">context: hero</span>
          <p className="label">Full-stack engineer · SaaS &amp; AI-driven development</p>
          <h1>
            <span className="ln"><span>No <span className="strike">awkward</span></span></span>
            <span className="ln"><span>surprises in your SaaS.</span></span>
          </h1>
          <p className="motto">Plan so you don&apos;t have to work so much.</p>
          <p className="lede">
            I design web apps from intent, draw clear boundaries before writing code, and keep AI-driven
            workflows on track. You get software that checks its own work.
          </p>
          <div className="ctas">
            <a className="btn" href={`mailto:${EMAIL}?subject=Project%20enquiry`}>Email me about a project</a>
            <a className="btn ghost" href="#work">See the work</a>
          </div>
        </section>

        <Contract label="hero → shift : WhyNow" />

        <section className="ctx">
          <span className="tab">context: the shift</span>
          <div className="head">
            <h2>Moving fast no longer means breaking things.</h2>
            <p>
              Discipline used to be a grind. Now it&apos;s a choice. Most software in use today was built under
              pressure to ship updates fast. Planning and research took weeks, so they got cut, and every rushed
              release added bugs and tech debt that better planning would have avoided. Our hands were tied. With
              AI, planning, research and tests take hours instead of weeks. Doing it properly is no longer the slow
              option. It&apos;s a decision, and I make it on every project.
            </p>
          </div>
          <div className="shift" role="table" aria-label="Then and now">
            <div className="shift-row shift-headrow" role="row">
              <span className="label" role="columnheader">Practice</span>
              <span className="label" role="columnheader">Then · hands tied</span>
              <span className="label" role="columnheader">Now · a choice</span>
            </div>
            {shift.map(([practice, then, now]) => (
              <div className="shift-row" role="row" key={practice}>
                <b role="cell">{practice}</b>
                <span className="then" role="cell">{then}</span>
                <span className="now" role="cell">{now}</span>
              </div>
            ))}
          </div>
          <div className="logs">
            <div className="log">
              <h3>git log · then</h3>
              <p className="meta">a typical rushed release</p>
              <ol>
                {[['a91f3c2', 'final fix for real'], ['77d02be', 'fix again'], ['3c5e9a1', 'hotfix prod'], ['e0b4417', 'wip'], ['19ac6d0', 'stuff']].map(([h, m]) => (
                  <li key={h}><span className="t">{h}</span><span className="bad">{m}</span></li>
                ))}
              </ol>
            </div>
            <div className="log">
              <h3>git log · now</h3>
              <p className="meta">the same feature, planned first</p>
              <ol>
                {[
                  ['4be81f0', 'feat(billing): retry failed charges with idempotency key'],
                  ['c27a9d3', 'test(billing): cover duplicate webhook delivery'],
                  ['8f10e6a', 'refactor(billing): move Stripe behind a payment port'],
                  ['d5c3b72', 'docs(adr): decide retries over manual reconciliation'],
                ].map(([h, m]) => (
                  <li key={h}><span className="t">{h}</span><span className="e">{m}</span></li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        <Contract label="shift → services : WhatIDo" />

        <section className="ctx">
          <span className="tab">context: services</span>
          <div className="head">
            <h2>Three ways I help</h2>
            <p>Each one starts with a plan you can read, and ends with something that proves it works.</p>
          </div>
          <div className="services">
            {services.map((s) => (
              <div className="svc" key={s.title}>
                <h3>{s.title}</h3>
                <p className="ev">{s.event}</p>
                <ul>{s.points.map((p) => <li key={p}>{p}</li>)}</ul>
              </div>
            ))}
          </div>
        </section>

        <Contract label="services → proof : EveryIntentHasAnEvent" />

        <section className="ctx proof">
          <span className="tab">context: proof</span>
          <div className="head">
            <h2>Every intent leaves an event</h2>
            <p>
              Double-entry thinking applied to software. Each thing your product promises is matched by a recorded
              event that proves it happened.
            </p>
          </div>
          <div className="pairs">
            <table>
              <thead>
                <tr><th>Intent</th><th>Event that proves it</th><th>Check</th></tr>
              </thead>
              <tbody>
                {pairs.map(([intent, event, how]) => (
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
              <span className="stamp">Verified</span>
            </div>
          </div>
          <div className="principles">
            <div><b>Plan first</b><span>The plan is the cheapest place to fix a mistake.</span></div>
            <div><b>Event-driven</b><span>Like double-entry, every change carries its own check.</span></div>
            <div><b>Clear boundaries (DDD)</b><span>Each part owns its rules. Nothing leaks.</span></div>
            <div><b>Inversion of control</b><span>Swap a provider without rewriting the product.</span></div>
          </div>
        </section>

        <Contract label="proof → work : Evidence" />

        <section className="ctx" id="work">
          <span className="tab">context: work</span>
          <div className="head">
            <h2>Recent work</h2>
            <p>Each project as the events that happened. Open one for the full case study.</p>
          </div>
          <div className="logs">
            {work.map((w) => (
              <Link href={`/work/${w.slug}`} className="log log-link" key={w.slug}>
                <h3>{w.name}</h3>
                <p className="meta">{w.meta}</p>
                <ol>
                  {w.events.map(([t, e]) => (
                    <li key={e}><span className="t">{t}</span><span className="e">{e}</span></li>
                  ))}
                </ol>
                <span className="more">Read the case study →</span>
              </Link>
            ))}
          </div>
        </section>

        <Contract label="work → you : ProjectStarted" />

        <section className="ctx cta">
          <span className="tab">context: next step</span>
          <h2>Tell me what your product needs to do.</h2>
          <p className="lede">I&apos;ll reply with a plan: the boundaries, the risks, and how we&apos;ll know it works.</p>
          <div className="ctas">
            <a className="btn" href={`mailto:${EMAIL}?subject=Project%20enquiry`}>Email me about a project</a>
            <a className="btn ghost" href="https://github.com/akshay-nm" target="_blank" rel="noopener noreferrer">GitHub</a>
            <a className="btn ghost" href="https://linkedin.com/in/akshay-nm" target="_blank" rel="noopener noreferrer">LinkedIn</a>
          </div>
          <p className="note email">{EMAIL}</p>
        </section>

        <footer className="foot">
          Prefer a shell? <Link href="/terminal">Open the terminal</Link>.
        </footer>
      </div>
    </div>
  )
}
