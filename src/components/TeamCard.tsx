import { useEffect, useRef, useState } from 'react'
import { MANUAL_ADJUST_STEP, MAX_TEAM_NAME_LENGTH } from '../game/constants'
import { teamStyle } from '../game/teams'
import type { Team } from '../game/types'
import { useCountUp } from '../hooks/useCountUp'

const DELTA_VISIBLE_MS = 1600

interface Props {
  readonly team: Team
  readonly index: number
  readonly leading: boolean
  readonly editing: boolean
  /** Whether this team's captain has a phone connected right now. */
  readonly phoneConnected: boolean
  /** It's this team's turn to pick a present. */
  readonly picking: boolean
  readonly onAdjust: (delta: number) => void
  readonly onRename: (name: string) => void
}

/** Shows the last score change ("+300") briefly after it happens. */
function useRecentDelta(score: number): number | null {
  const [delta, setDelta] = useState<number | null>(null)
  const previous = useRef(score)

  useEffect(() => {
    const change = score - previous.current
    previous.current = score
    if (change === 0) return undefined
    setDelta(change)
    const timer = window.setTimeout(() => setDelta(null), DELTA_VISIBLE_MS)
    return () => window.clearTimeout(timer)
  }, [score])

  return delta
}

export function TeamCard({ team, index, leading, editing, phoneConnected, picking, onAdjust, onRename }: Props) {
  const shown = useCountUp(team.score)
  const delta = useRecentDelta(team.score)

  return (
    <article
      className={`team ${leading ? 'team--leading' : ''}`}
      style={teamStyle(index)}
      data-team-id={team.id}
      aria-label={`${team.name}: ${team.score} points${leading ? ', in the lead' : ''}`}
    >
      {phoneConnected && <span className="team__phone" title="Phone connected" aria-hidden="true" />}
      {editing ? (
        <input
          className="team__name-input"
          defaultValue={team.name}
          maxLength={MAX_TEAM_NAME_LENGTH}
          aria-label={`Rename ${team.name}`}
          onBlur={(e) => onRename(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      ) : (
        <h3 className="team__name">
          {leading && <span className="team__star" aria-hidden="true">★</span>}
          {team.name}
          {picking && <span className="team__picking">Picking</span>}
        </h3>
      )}

      <p className={`team__score ${team.score < 0 ? 'team__score--negative' : ''}`} aria-hidden="true">
        {shown.toLocaleString()}
      </p>

      {delta !== null && (
        <span key={`${team.score}`} className={`team__delta ${delta < 0 ? 'team__delta--down' : ''}`} aria-hidden="true">
          {delta > 0 ? `+${delta}` : delta}
        </span>
      )}

      {editing && (
        <div className="team__adjust">
          <button type="button" className="button button--small" onClick={() => onAdjust(-MANUAL_ADJUST_STEP)}>
            −{MANUAL_ADJUST_STEP}
          </button>
          <button type="button" className="button button--small" onClick={() => onAdjust(MANUAL_ADJUST_STEP)}>
            +{MANUAL_ADJUST_STEP}
          </button>
        </div>
      )}
    </article>
  )
}
