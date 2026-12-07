import { SUBJECT_INFO, type CrackRound, type CrackStage } from '../../game/crack'
import { teamStyle } from '../../game/teams'
import type { Team } from '../../game/types'
import { CrackBuddy, type BuddyMood } from './CrackBuddy'

const nameOf = (teams: readonly Team[], id: string) => teams.find((t) => t.id === id)?.name ?? id
const styleOf = (teams: readonly Team[], id: string) => teamStyle(teams.findIndex((t) => t.id === id))

/** The four buddies in a row, each with their name, subject and points. */
export function CrackCast({ rounds }: { rounds: readonly CrackRound[] }) {
  return (
    <ul className="crack-cast" aria-label="The subjects">
      {rounds.map((round, i) => (
        <li key={round.subject} className={`crack-cast__member crack--${round.subject}`} style={{ animationDelay: `${i * 120}ms` }}>
          <CrackBuddy subject={round.subject} mood="idle" />
          <span className="crack-cast__name">{SUBJECT_INFO[round.subject].buddy}</span>
          <span className="crack-cast__subject">
            {round.ladder ? 'Math Ladder' : SUBJECT_INFO[round.subject].label} · {round.points}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Shown before the first Trivia Crack of the game: how it plays. */
export function CrackRules({ value, piece }: { value: number; piece: number }) {
  return (
    <ol className="crack-rules" aria-label="How to play">
      <li>Four questions: Math, Science, Geography and History, {piece} points each.</li>
      <li>
        Type all four answers on your phone, then tap <strong>Lock it in</strong>.
      </li>
      <li>The host checks every answer, so spelling doesn't matter.</li>
      <li>The team that picked this tile keeps every one it gets right.</li>
      <li>Missed one? It trickles down to the next team in turn that got it right.</li>
      <li>Get all four and you take the whole {value}!</li>
    </ol>
  )
}

function moodFor(stage: CrackStage, round: CrackRound): BuddyMood {
  if (stage === 'answering' && !round.ladder) return 'think'
  if (!round.revealed) return 'idle'
  return round.winners.length > 0 ? 'happy' : 'sad'
}

const markIcon = (mark: boolean | null) => (mark === true ? '✓' : mark === false ? '✗' : '–')

interface CardProps {
  readonly round: CrackRound
  readonly stage: CrackStage
  readonly teams: readonly Team[]
  readonly order: readonly string[]
  readonly answers: Readonly<Record<string, string>>
  readonly upNext: boolean
}

/** One subject: its buddy and question, then, once revealed, the answer and who snagged it. */
export function CrackCard({ round, stage, teams, order, answers, upNext }: CardProps) {
  const piece = round.points
  const names = round.winners.map((id) => nameOf(teams, id)).join(' & ')
  const info = SUBJECT_INFO[round.subject]
  const winnerStyle = round.revealed && round.winners.length === 1 ? styleOf(teams, round.winners[0]) : undefined
  const classes = [
    'crack-card',
    `crack--${round.subject}`,
    round.revealed ? 'crack-card--revealed' : '',
    upNext ? 'crack-card--next' : '',
    round.revealed && round.winners.length > 0 ? 'crack-card--won' : '',
    round.ladder ? 'crack-card--ladder' : '',
  ].join(' ')
  return (
    <li className={classes} style={winnerStyle} aria-label={`${info.label} for ${piece}`}>
      <CrackBuddy subject={round.subject} mood={moodFor(stage, round)} className="crack-card__buddy" />
      <div className="crack-card__body">
        <p className="crack-card__subject">
          {round.ladder ? 'Math Ladder' : info.label} <span className="crack-card__points">{piece}</span>
          {round.ladder && <span className="crack-card__up">Daily Double</span>}
          {round.aloud && !round.revealed && <span className="crack-card__up">Out loud</span>}
          {upNext && <span className="crack-card__up">Up next</span>}
        </p>
        <p className="crack-card__prompt">{round.ladder && !round.revealed ? 'Last: a 60-second race up the ladder of quick sums.' : round.prompt}</p>
        {round.revealed && (
          <>
            <p className={round.answer.length > 40 ? 'crack-card__answer crack-card__answer--long' : 'crack-card__answer'}>
              <span>Answer</span> {round.answer}
            </p>
            <ul className="crack-card__teams" aria-label={`${info.label} answers`}>
              {order.map((teamId) => {
                const mark = round.ladder ? (round.winners.includes(teamId) ? true : null) : round.marks[teamId]
                return (
                  <li key={teamId} style={styleOf(teams, teamId)} className={round.winners.includes(teamId) ? 'crack-card__team--won' : ''}>
                    <span className="crack-card__mark" aria-label={mark ? 'right' : 'wrong'}>
                      {markIcon(mark)}
                    </span>
                    <span className="crack-card__team">{nameOf(teams, teamId)}</span>
                    <span className="crack-card__said">{round.aloud ? 'Out loud' : answers[teamId] || '(blank)'}</span>
                  </li>
                )
              })}
            </ul>
            <p className="crack-card__result">
              {names ? `${names} snag${round.winners.length > 1 ? '' : 's'} ${piece}!` : 'Nobody got it'}
            </p>
          </>
        )}
      </div>
    </li>
  )
}

/** While answering: who has locked in. */
export function CrackLocks({ teams, order, locked }: { teams: readonly Team[]; order: readonly string[]; locked: readonly string[] }) {
  return (
    <ul className="crack-locks" aria-label="Locked in">
      {order.map((teamId) => {
        const done = locked.includes(teamId)
        return (
          <li key={teamId} style={styleOf(teams, teamId)} className={done ? 'crack-lock crack-lock--done' : 'crack-lock'}>
            {nameOf(teams, teamId)}: {done ? 'Locked in ✓' : 'Answering…'}
          </li>
        )
      })}
    </ul>
  )
}

/** After the last reveal: what each team won. */
export function CrackTotals({ teams, order, totals, value }: { teams: readonly Team[]; order: readonly string[]; totals: Readonly<Record<string, number>>; value: number }) {
  return (
    <ul className="crack-locks crack-totals" aria-label="Points won">
      {order.map((teamId) => (
        <li key={teamId} style={styleOf(teams, teamId)} className={totals[teamId] > 0 ? 'crack-lock crack-lock--done' : 'crack-lock'}>
          {nameOf(teams, teamId)}: +{totals[teamId] ?? 0}
          {totals[teamId] === value ? ' Clean sweep!' : ''}
        </li>
      ))}
    </ul>
  )
}
