import type { Verdicts } from '../../game/answers'
import { MAX_ANSWER_LENGTH } from '../../shared/protocol'
import { teamStyle } from '../../game/teams'
import type { Team } from '../../game/types'
import type { LiveRound } from '../../party/liveRound'

interface Props {
  readonly teams: readonly Team[]
  readonly round: LiveRound
  readonly verdicts: Verdicts
  readonly connectedTeamIds: readonly string[]
  readonly numeric: boolean
  readonly onHostSet: (teamId: string, text: string) => void
}

function Card({
  team,
  index,
  round,
  verdicts,
  connected,
  numeric,
  onHostSet,
}: { team: Team; index: number; connected: boolean } & Omit<Props, 'teams' | 'connectedTeamIds'>) {
  const text = round.submissions[team.id] ?? ''
  const locked = round.locked.includes(team.id)
  const verdict = verdicts[team.id]

  if (round.revealed) {
    const outcome = verdict ? (verdict.correct ? 'right' : 'wrong') : 'empty'
    return (
      <li className={`submission submission--${outcome}`} style={teamStyle(index)}>
        <span className="submission__team">{team.name}</span>
        <span className="submission__text">{text || 'No answer'}</span>
        {verdict && <span className="submission__detail">{verdict.detail}</span>}
        {verdict && verdict.points > 0 && <span className="submission__points">+{verdict.points}</span>}
      </li>
    )
  }

  return (
    <li className={`submission ${locked ? 'submission--locked' : ''}`} style={teamStyle(index)}>
      <span className="submission__team">{team.name}</span>
      {locked ? (
        <span className="submission__text">Locked in</span>
      ) : (
        <label className="submission__entry">
          <span className="visually-hidden">Answer for {team.name}</span>
          <input
            value={text}
            maxLength={MAX_ANSWER_LENGTH}
            inputMode={numeric ? 'decimal' : 'text'}
            autoComplete="off"
            placeholder={connected ? 'Waiting for phone' : numeric ? 'e.g. 2.5m' : 'Type their answer'}
            onChange={(e) => onHostSet(team.id, e.target.value)}
          />
        </label>
      )}
    </li>
  )
}

/**
 * Every team's typed answer. Phone answers stay hidden behind "Locked in" until the reveal;
 * the host can type for teams without a phone.
 */
export function SubmissionsPanel({ teams, connectedTeamIds, ...rest }: Props) {
  return (
    <ul className="submissions" aria-label="Team answers">
      {teams.map((team, i) => (
        <Card key={team.id} team={team} index={i} connected={connectedTeamIds.includes(team.id)} {...rest} />
      ))}
    </ul>
  )
}
