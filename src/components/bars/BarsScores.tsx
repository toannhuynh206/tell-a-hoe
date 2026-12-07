import type { BarsStatus } from '../../game/bars'
import { teamStyle } from '../../game/teams'
import type { BarsQuestion, Team } from '../../game/types'

interface Props {
  readonly question: BarsQuestion
  readonly teams: readonly Team[]
  readonly status: BarsStatus
  readonly upTeam: string | null
}

const mark = (r: boolean | null) => (r === true ? '✓' : r === false ? '✗' : '')
const markClass = (r: boolean | null) => (r === true ? 'bars__got' : r === false ? 'bars__miss' : undefined)

/** ✓ / ✗ per round, the bonus (×2, ✗, or kept), and each team's Bar for Bar total. */
export function BarsScores({ question, teams, status, upTeam }: Props) {
  const { bonus } = status
  const bonusMark = (teamId: string) => {
    if (bonus.teamId !== teamId || bonus.gamble === null) return { text: '', className: undefined }
    if (!bonus.gamble) return { text: 'Kept', className: 'bars__kept' }
    if (bonus.result === null) return { text: '…', className: undefined }
    return bonus.result ? { text: '×2', className: 'bars__got' } : { text: '✗', className: 'bars__miss' }
  }
  return (
    <table className="bars__scores" aria-label="Scores">
      <thead>
        <tr>
          <th scope="col">Team</th>
          {question.levels.map((l, i) => (
            <th key={i} scope="col">
              {l.points}
            </th>
          ))}
          {question.bonus && <th scope="col">Bonus</th>}
          <th scope="col">Total</th>
        </tr>
      </thead>
      <tbody>
        {teams.map((t, i) => {
          const b = bonusMark(t.id)
          return (
            <tr key={t.id} style={teamStyle(i)} className={upTeam === t.id ? 'bars__row--up' : undefined}>
              <th scope="row">{t.name}</th>
              {status.grid[t.id].map((r, li) => (
                <td key={li} className={markClass(r)}>
                  {mark(r)}
                </td>
              ))}
              {question.bonus && <td className={b.className}>{b.text}</td>}
              <td className="bars__total">{status.totals[t.id]}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
