'use client'

import { useSyncExternalStore } from 'react'
import { heroStore } from './heroStore'

const STEPS = ['Plan', 'Boundaries', 'Build', 'Verify']

function captions(touch: boolean) {
  return [
    <>Most software starts here: rushed, tangled, untested.</>,
    <><em>Plan.</em> Research and design take hours now, so they happen first.</>,
    <><em>Boundaries.</em> Every piece gets one home. Nothing leaks.</>,
    <><em>Build.</em> With the plan done, building is the quick part.</>,
    <><em>Verify.</em> Every event gets a check. AI moves fast, but only through the checkpoint.</>,
    <>{touch ? 'Drag across' : 'Move your cursor through'} the system. It catches whatever you throw at it.</>,
  ]
}

const noTouch = () => false
const isTouch = () => !matchMedia('(pointer: fine)').matches

// The narration beside the hero scene: which step is playing, a caption, and live counters.
export function HeroStory() {
  const phase = useSyncExternalStore(heroStore.subscribe, heroStore.getPhase, () => 4)
  const touch = useSyncExternalStore(() => () => {}, isTouch, noTouch)

  return (
    <div className="story">
      <ol className="steps">
        {STEPS.map((s, i) => (
          <li key={s} className={i === phase - 1 ? 'on' : i < phase - 1 || (phase === 5 && i === 3) ? 'done' : ''}>{s}</li>
        ))}
      </ol>
      <p className="caption" aria-live="polite">{captions(touch)[phase]}</p>
      <div className="live">
        <i aria-hidden="true" />
        events <b ref={(el) => heroStore.bindCounter('ev', el)}>0</b> · verified <b ref={(el) => heroStore.bindCounter('ok', el)}>0</b> ·
        issues caught <b ref={(el) => heroStore.bindCounter('bug', el)}>0</b> · unmatched <b>0</b>
        <button className="replay" type="button" onClick={() => heroStore.replay()}>Replay</button>
      </div>
    </div>
  )
}
