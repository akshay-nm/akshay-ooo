'use client'

import { useEffect } from 'react'
import { installDeck } from './deck'

// Scroll gestures step between the hero and each issue in "What I fix"; below that, ordinary scrolling (see deck.ts).
export function SectionDeck() {
  useEffect(() => installDeck(), [])
  return null
}
