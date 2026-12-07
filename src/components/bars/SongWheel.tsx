import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { playWheel } from '../../audio/sounds'
import { landingRotation, pegTimes, SPIN_EASING_CSS, wedgePath } from './wheel'

export const SPIN_MS = 5000
/** How long the landed song's name shows on the wheel before its video comes up. */
export const REVEAL_MS = 2200
const RADIUS = 200
const COLORS = ['#b8213b', '#1f5040', '#e9b949', '#8e1830', '#163d2e']

interface Props {
  /** Song titles, one per wedge. They're never written on the wheel, only shown once it lands. */
  readonly labels: readonly string[]
  /** Which label it lands on, once spun (null: waiting to spin). */
  readonly landOn: number | null
  /** Called when the wheel lands and shows the song. */
  readonly onLanded?: () => void
  /** Called once the song has been shown, to move on to it. */
  readonly onStopped: () => void
}

/**
 * The song wheel for Bar for Bar: blank colored wedges, so nobody knows what's coming. It spins,
 * eases to a stop, then shows the song it landed on.
 */
export function SongWheel({ labels, landOn, onLanded, onStopped }: Props) {
  const [jitter] = useState(() => Math.random())
  const [landed, setLanded] = useState(false)
  // Kept in a ref so a new callback each render doesn't restart the spin timers.
  const landedRef = useRef(onLanded)
  useEffect(() => {
    landedRef.current = onLanded
  })
  const count = labels.length
  const rotation = landOn === null ? 0 : landingRotation(landOn, count, jitter)

  useEffect(() => {
    if (landOn === null) return undefined
    playWheel(pegTimes(rotation, SPIN_MS / 1000), SPIN_MS / 1000)
    const land = window.setTimeout(() => {
      setLanded(true)
      landedRef.current?.()
    }, SPIN_MS)
    const done = window.setTimeout(onStopped, SPIN_MS + REVEAL_MS)
    return () => {
      window.clearTimeout(land)
      window.clearTimeout(done)
    }
    // `rotation` only changes when `landOn` does, so the spin starts exactly once.
  }, [landOn, onStopped, rotation])

  return (
    <figure className="wheel" aria-label={landOn === null ? 'Song wheel' : landed ? 'The wheel landed' : 'The wheel is spinning'}>
      <div className="wheel__pointer" aria-hidden="true" />
      <svg viewBox={`${-RADIUS - 6} ${-RADIUS - 6} ${RADIUS * 2 + 12} ${RADIUS * 2 + 12}`} className="wheel__svg">
        <circle r={RADIUS + 4} className="wheel__rim" />
        <g className="wheel__spin" style={{ '--turn': `${rotation}deg`, '--spin-ms': `${SPIN_MS}ms`, '--spin-ease': SPIN_EASING_CSS } as CSSProperties}>
          {labels.map((label, i) => (
            <path
              key={label}
              d={wedgePath(i, count, RADIUS)}
              fill={COLORS[i % COLORS.length]}
              className={landed && i === landOn ? 'wheel__wedge wheel__wedge--won' : 'wheel__wedge'}
            />
          ))}
        </g>
        <circle r={26} className="wheel__hub" />
      </svg>
      {landed && landOn !== null && (
        <figcaption className="wheel__result" aria-live="polite">
          {labels[landOn]}
        </figcaption>
      )}
    </figure>
  )
}
