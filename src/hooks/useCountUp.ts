import { useEffect, useRef, useState } from 'react'
import { prefersReducedMotion } from './reducedMotion'

const DURATION_MS = 700

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3

/** Animates a number from its previous value to the new one. */
export function useCountUp(target: number): number {
  const [shown, setShown] = useState(target)
  const from = useRef(target)

  useEffect(() => {
    const start = from.current
    if (start === target || prefersReducedMotion()) {
      from.current = target
      return undefined
    }
    const began = performance.now()
    let frame = 0
    const step = (now: number) => {
      const t = Math.min(1, (now - began) / DURATION_MS)
      const value = Math.round(start + (target - start) * easeOutCubic(t))
      // Track what's on screen so an interrupted animation resumes from here.
      from.current = value
      setShown(value)
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [target])

  return prefersReducedMotion() ? target : shown
}
