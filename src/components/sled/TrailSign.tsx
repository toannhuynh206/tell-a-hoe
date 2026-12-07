import type { RunTier } from '../../game/sled'
import { TIERS } from '../../game/sled'

const SIZE = 24

/** Ski-trail difficulty symbols, plus a crash marker for wipeouts. */
function Shape({ tier }: { tier: RunTier | 'wipeout' }) {
  switch (tier) {
    case 'bunny':
      return (
        <g fill="#fbfaf7">
          <ellipse cx="8.5" cy="7" rx="2.4" ry="6" />
          <ellipse cx="15.5" cy="7" rx="2.4" ry="6" />
          <circle cx="12" cy="15.5" r="6.5" />
        </g>
      )
    case 'offPiste':
      return (
        <g>
          <path d="M12 2 L23 21 H1 Z" fill="#f2a13a" />
          <rect x="11" y="8" width="2.2" height="7" rx="1" fill="#0a2219" />
          <circle cx="12.1" cy="17.8" r="1.3" fill="#0a2219" />
        </g>
      )
    case 'green':
      return <circle cx="12" cy="12" r="10" fill="#2fa564" />
    case 'blue':
      return <rect x="2.5" y="2.5" width="19" height="19" rx="1.5" fill="#2f6fe0" />
    case 'black':
      return <path d="M12 1.5 L22.5 12 L12 22.5 L1.5 12 Z" fill="#0b0d0c" stroke="#fbfaf7" strokeWidth="1.5" />
    case 'doubleBlack':
      return (
        <g fill="#0b0d0c" stroke="#fbfaf7" strokeWidth="1.3">
          <path d="M6.5 5 L12 12 L6.5 19 L1 12 Z" />
          <path d="M17.5 5 L23 12 L17.5 19 L12 12 Z" />
        </g>
      )
    case 'wipeout':
      return <path d="M5 5 L19 19 M19 5 L5 19" stroke="#e0475f" strokeWidth="4" strokeLinecap="round" />
  }
}

interface Props {
  readonly tier: RunTier | 'wipeout'
  readonly size?: number
}

export function TrailSign({ tier, size = SIZE }: Props) {
  const label = tier === 'wipeout' ? 'Wipeout' : TIERS[tier].label
  return (
    <svg className="trail-sign" width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={label}>
      <Shape tier={tier} />
    </svg>
  )
}
