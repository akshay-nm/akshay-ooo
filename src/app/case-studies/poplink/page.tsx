import type { Metadata } from 'next'
import { CaseEnd, CaseHeader, ShortVersion } from '@/components/case/CaseParts'

export const metadata: Metadata = {
  title: 'Poplink Ads · Case study · Akshay Kumar',
  description: 'Founding engineer: contextual ads for blogs, matched on content rather than on people. No user tracking, no cookies.',
}

const STEPS = [
  ['Read the articles', 'Client articles were stored and classified, with each article and its key words and phrases mapped to a context.'],
  ['Read the ads', 'Ads were classified the same way, so the matching ads for every article could be worked out in advance.'],
  ['One script tag', 'Publishers added a single tag to their pages, like Google’s gtag. It told the backend which article was being read.'],
  ['Ads on the words themselves', 'The script watched which keywords were on screen. When one scrolled into view, its matching ad appeared as a pop-up link on that word: hence “Poplink”.'],
  ['Clicks without cookies', 'A click passed through a short redirect that recorded it, credited the publisher and gave advertisers their conversion data.'],
] as const

export default function PoplinkCaseStudy() {
  return (
    <>
      <CaseHeader
        years="2022"
        name="Poplink Ads"
        lede="Contextual ads for blogs, without third-party cookies. I built it from the start, as the founding engineer."
        meta={[
          ['Role', 'Founding engineer'],
          ['Product', 'Contextual ad overlays for publishers'],
          ['Stack', 'React, Node.js, NLP'],
        ]}
      />

      <ShortVersion
        situation="The ad industry was moving away from third-party cookies and user tracking."
        problem="Publishers still needed relevant ads, without following their readers around."
        did="Built a system that matches ads to what an article is about, delivered through one script tag, with ads shown as pop-up links on the words they relate to."
        outcome="Relevant ads matched on content, not on people: no user tracking and no cookies, with clicks still attributed to publishers."
      />

      <section className="case-highlight">
        <p className="label">How it worked</p>
        <h2>From an article to a click, in five steps</h2>
        <ol className="case-steps">
          {STEPS.map(([title, text]) => <li key={title}><b>{title}</b><p>{text}</p></li>)}
        </ol>
      </section>

      <section className="case-also">
        <p className="label">Under the hood</p>
        <ul>
          {[
            ['Classification', 'Articles and ads classified with MonkeyLearn.'],
            ['Matching', 'Article-to-ad matches pre-computed, so serving is a lookup.'],
            ['The script', 'Lightweight, with minimal impact on page load.'],
            ['Visibility', 'Keywords tracked in the viewport as the reader scrolls.'],
            ['Privacy', 'No user tracking and no cookies, by design.'],
          ].map(([t, l]) => <li key={t}><div className="row"><b>{t}</b> <span>{l}</span></div></li>)}
        </ul>
      </section>

      <CaseEnd next={{ href: '/case-studies/entendre', name: 'Entendre Finance', label: 'Previous case study' }} />
    </>
  )
}
