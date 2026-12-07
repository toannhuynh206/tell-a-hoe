import { teamStyle } from '../../game/teams'
import type { Team } from '../../game/types'

export interface Award {
  readonly teamId: string
  readonly value: number
}

interface Props {
  readonly teams: readonly Team[]
  readonly value: number
  readonly missed: readonly string[]
  /** The team whose turn it is to answer, highlighted. */
  readonly up?: string | null
  /** Points worked out automatically (Fermi, spelling, rare answers), shown once revealed. */
  readonly autoAwards: readonly Award[]
  readonly onAward: (teamId: string) => void
  readonly onAwardMany: (awards: readonly Award[]) => void
}

function describeAwards(awards: readonly Award[], teams: readonly Team[]): string {
  return awards.map((a) => `${teams.find((t) => t.id === a.teamId)?.name ?? a.teamId} +${a.value}`).join(', ')
}

/**
 * The three team panels under the question. Whose turn it is glows, teams that missed dim, and
 * the host awards from the remote (clicking a panel works too).
 */
export function AwardPanel({ teams, value, missed, up = null, autoAwards, onAward, onAwardMany }: Props) {
  const suggested = new Map(autoAwards.map((a) => [a.teamId, a.value]))

  return (
    <footer className="award" aria-label="Award points">
      {autoAwards.length > 0 && (
        <button type="button" className="button button--primary award__auto" onClick={() => onAwardMany(autoAwards)}>
          Give out points: {describeAwards(autoAwards, teams)}
        </button>
      )}
      <ul className="award__teams">
        {teams.map((team, i) => {
          const hasMissed = missed.includes(team.id)
          const autoPoints = suggested.get(team.id)
          return (
            <li
              key={team.id}
              className={`award__team ${hasMissed ? 'award__team--missed' : ''} ${autoPoints ? 'award__team--suggested' : ''} ${team.id === up ? 'award__team--up' : ''}`}
              style={teamStyle(i)}
            >
              <button type="button" className="award__correct" onClick={() => onAward(team.id)}>
                <span className="award__name">{team.name}</span>
                <span className="award__points">+{value}</span>
                <kbd className="award__key" aria-hidden="true">{i + 1}</kbd>
              </button>
              {autoPoints !== undefined && <span className="award__badge">Earned {autoPoints}</span>}
            </li>
          )
        })}
      </ul>
    </footer>
  )
}
