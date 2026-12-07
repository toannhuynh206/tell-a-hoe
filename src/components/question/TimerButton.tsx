import type { CSSProperties } from 'react'
import type { Countdown } from '../../hooks/useCountdown'

const WARNING_SECONDS = 5

/** A ring that drains as time runs out. Click (or press T) to start or pause. */
export function TimerButton({ timer, total }: { readonly timer: Countdown; readonly total: number }) {
  const { remaining, running, toggle } = timer
  const progress = remaining / total
  const state = remaining === 0 ? 'done' : remaining <= WARNING_SECONDS && running ? 'warning' : running ? 'running' : 'idle'
  const label = remaining === 0 ? "Time's up" : running ? `Pause timer, ${remaining} seconds left` : `Start ${remaining} second timer`

  return (
    <button
      type="button"
      className={`timer timer--${state}`}
      style={{ '--progress': progress } as CSSProperties}
      onClick={toggle}
      aria-label={label}
      title="Start or pause the timer (T)"
    >
      <span className="timer__number">{remaining === 0 ? '0' : remaining}</span>
    </button>
  )
}
