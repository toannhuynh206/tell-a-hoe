import { useEffect, useRef, useState } from 'react'
import type { CrackQuestion, JourneyStop } from '../../game/types'
import { HOP_SECONDS } from '../journey/journeyLayout'

/** How long the map stays up after the traveler arrives, before the cards come back. */
const LINGER_SECONDS = 4

export interface JourneyRevealState {
  readonly stops: readonly JourneyStop[] | null
  readonly close: () => void
}

/** When a subject with a route is revealed, its map takes over the TV until it plays out (or the host moves on). */
export function useJourneyReveal(question: CrackQuestion, revealed: number): JourneyRevealState {
  const [open, setOpen] = useState<number | null>(null)
  const seen = useRef(revealed)
  useEffect(() => {
    if (revealed > seen.current && question.questions[revealed - 1]?.journey) setOpen(revealed - 1)
    seen.current = revealed
  }, [revealed, question])

  const item = open === null ? null : question.questions[open]
  const stops = item?.journey ?? null
  useEffect(() => {
    if (!stops) return undefined
    const id = window.setTimeout(() => setOpen(null), (HOP_SECONDS * (stops.length - 1) + LINGER_SECONDS) * 1000)
    return () => window.clearTimeout(id)
  }, [stops])

  return { stops, close: () => setOpen(null) }
}
