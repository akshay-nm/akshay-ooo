import type { ReactNode } from 'react'
import Link from 'next/link'
import { fontVars } from '../fonts'
import { SiteHeader } from '@/components/case/CaseParts'
import '../home.css'
import './case.css'

// Case studies share the home page's design: its type, dark theme, green accent and header.
export default function CaseStudiesLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`home case ${fontVars}`}>
      <SiteHeader />
      <main className="gutter">
        <article className="wrap case-body">{children}</article>
      </main>
      <footer className="gutter">
        <div className="wrap foot">
          <Link href="/">akshay.ooo</Link> · <Link href="/dev-log">Dev log</Link> · Prefer a shell? <Link href="/terminal">Open the terminal</Link>.
        </div>
      </footer>
    </div>
  )
}
