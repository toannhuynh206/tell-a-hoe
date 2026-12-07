import { useCallback, useEffect, useRef, useState } from 'react'

const TICK_MS = 1000

export interface Countdown {
  readonly remaining: number
  readonly running: boolean
  readonly toggle: () => void
  readonly reset: () => void
}

interface Callbacks {
  readonly onTick?: (left: number) => void
  readonly onDone?: () => void
}

interface Options extends Callbacks {
  /** Start counting as soon as the timer appears. */
  readonly autoStart?: boolean
}

/**
 * A pausable countdown. `onTick` fires each second with the time left; `onDone` fires once at zero.
 */
export function useCountdown(seconds: number, { onTick, onDone, autoStart = false }: Options = {}): Countdown {
  const [remaining, setRemaining] = useState(seconds)
  const [running, setRunning] = useState(autoStart)
  // Mirrors `remaining` so the interval can read it without side effects inside a state updater.
  const remainingRef = useRef(seconds)
  const callbacks = useRef<Callbacks>({ onTick, onDone })

  useEffect(() => {
    callbacks.current = { onTick, onDone }
  }, [onTick, onDone])

  useEffect(() => {
    if (!running) return undefined
    const timer = window.setInterval(() => {
      // Already finished; the interval just hasn't been cleared by a re-render yet.
      if (remainingRef.current === 0) return
      const next = Math.max(0, remainingRef.current - 1)
      remainingRef.current = next
      setRemaining(next)
      if (next === 0) {
        setRunning(false)
        callbacks.current.onDone?.()
      } else {
        callbacks.current.onTick?.(next)
      }
    }, TICK_MS)
    return () => window.clearInterval(timer)
  }, [running])

  const setTo = useCallback((value: number) => {
    remainingRef.current = value
    setRemaining(value)
  }, [])

  const toggle = useCallback(() => {
    if (remainingRef.current === 0) setTo(seconds)
    setRunning((prev) => !prev)
  }, [seconds, setTo])

  const reset = useCallback(() => {
    setRunning(false)
    setTo(seconds)
  }, [seconds, setTo])

  return { remaining, running, toggle, reset }
}
