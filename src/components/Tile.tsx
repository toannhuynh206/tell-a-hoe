import type { CSSProperties } from 'react'
import { teamStyle } from '../game/teams'

export interface TileWinner {
  readonly name: string
  readonly index: number
}

interface Props {
  readonly category: string
  readonly value: number
  readonly used: boolean
  /** Play the unwrap animation when this present opens. */
  readonly unwrap: boolean
  readonly winners: readonly TileWinner[]
  readonly delayIndex: number
  readonly onOpen: () => void
}

const MAX_NAMED_WINNERS = 2

function describeWinners(winners: readonly TileWinner[]): string {
  if (winners.length === 0) return 'Nobody'
  if (winners.length <= MAX_NAMED_WINNERS) return winners.map((w) => w.name).join(' & ')
  return `${winners.length} teams`
}

/** A wrapped present. Once played it's unwrapped, showing who won it, or left empty if nobody did. */
export function Tile({ category, value, used, unwrap, winners, delayIndex, onOpen }: Props) {
  if (used) {
    const label = describeWinners(winners)
    const won = winners.length > 0
    // An unwrapped present: lid off and leaning on the box, tissue paper in the winner's color.
    return (
      <div
        className={`tile tile--opened ${won ? 'tile--won' : 'tile--empty'} ${unwrap ? 'tile--unwrapping' : ''}`}
        style={won ? teamStyle(winners[0].index) : undefined}
        aria-label={`${category} for ${value}: ${won ? `won by ${label}` : 'nobody scored'}`}
      >
        {won && <span className="gift__tissue" aria-hidden="true" />}
        <span className="gift__box" aria-hidden="true">
          <span className="gift__ribbon" />
        </span>
        <span className="gift__lid" aria-hidden="true">
          <span className="gift__ribbon" />
          <span className="gift__bow" />
        </span>
        <span className="gift__tag">
          <span className="gift__value">{value}</span>
          <span className="gift__winner">{label}</span>
        </span>
      </div>
    )
  }

  // The drop-in entrance lives on the wrapper so hover effects on the present never restart it.
  return (
    <div className="tile-slot" style={{ '--delay': delayIndex } as CSSProperties}>
      <button type="button" className="tile tile--wrapped" onClick={onOpen} aria-label={`${category} for ${value}`}>
        <span className="tile__ribbon tile__ribbon--v" aria-hidden="true" />
        <span className="tile__ribbon tile__ribbon--h" aria-hidden="true" />
        <span className="tile__tag">{value}</span>
      </button>
    </div>
  )
}
