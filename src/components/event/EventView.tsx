import { useEffect, useRef } from 'react'
import { teamStyle } from '../../game/teams'
import type { Category, EventQuestion, Team } from '../../game/types'
import { useHotkeys } from '../../hooks/useHotkeys'
import { useRemoteCommands } from '../../remote/commandBus'
import '../question/QuestionView.css'
import './event.css'

interface Props {
  readonly category: Category
  readonly question: EventQuestion
  readonly teams: readonly Team[]
  readonly onAward: (teamId: string) => void
  readonly onNobody: () => void
  readonly onBack: () => void
}

/**
 * A game played away from the screen, like Beerio Kart on the Wii. The TV is just the title card
 * with the rules; when the race is over the host taps the winning team (here or on the remote).
 */
export function EventView({ category, question, teams, onAward, onNobody, onBack }: Props) {
  const dialogRef = useRef<HTMLElement>(null)

  useEffect(() => {
    dialogRef.current?.focus()
  }, [])

  useRemoteCommands({ back: onBack, award: ({ teamId }) => onAward(teamId), nobody: onNobody })
  useHotkeys({
    Escape: onBack,
    n: onNobody,
    ...Object.fromEntries(teams.map((t, i) => [String(i + 1), () => onAward(t.id)])),
  })

  return (
    <div className="question-backdrop">
      <section
        ref={dialogRef}
        tabIndex={-1}
        className="question event"
        role="dialog"
        aria-modal="true"
        aria-labelledby="event-heading"
      >
        <header className="question__header">
          <button type="button" className="button button--ghost" onClick={onBack}>
            Back to board
          </button>
          <p className="question__category">
            {category.title}
            <span className="question__value">{question.value}</span>
          </p>
          <span aria-hidden="true" />
        </header>

        <div className="event__stage">
          <div className="event__flag" aria-hidden="true" />
          <h2 id="event-heading" className="event__title">
            {question.title}
          </h2>
          {question.tagline && <p className="event__tagline">{question.tagline}</p>}
          {question.rules.length > 0 && (
            <ol className="event__rules" aria-label="Rules">
              {question.rules.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ol>
          )}
        </div>

        <footer className="event__winner" aria-label="Who won?">
          <p className="event__ask">Who won?</p>
          <ul className="event__teams">
            {teams.map((team, i) => (
              <li key={team.id} style={teamStyle(i)}>
                <button type="button" className="event__team" onClick={() => onAward(team.id)}>
                  {team.name}
                  <span className="event__points">+{question.value}</span>
                </button>
              </li>
            ))}
          </ul>
        </footer>
      </section>
    </div>
  )
}
