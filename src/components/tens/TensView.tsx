import { useEffect, useRef, type CSSProperties } from 'react'
import { playCorrect, playLockIn, playWrong } from '../../audio/sounds'
import { teamStyle } from '../../game/teams'
import { lastGuessResult, tensEntries, tensStatus } from '../../game/tens'
import type { Category, Team, TensProgress, TensQuestion } from '../../game/types'
import { useHotkeys } from '../../hooks/useHotkeys'
import { useThinkingMusic } from '../../hooks/useThinkingMusic'
import { useRemoteCommands } from '../../remote/commandBus'
import type { Award } from '../question/AwardPanel'
import '../question/QuestionView.css'
import './tens.css'
import { TensHowTo } from './TensHowTo'

interface Props {
  readonly category: Category
  readonly question: TensQuestion
  readonly teams: readonly Team[]
  readonly progress: TensProgress
  readonly onStart: () => void
  readonly onEnd: () => void
  readonly onAwardMany: (awards: readonly Award[]) => void
  readonly onNobody: () => void
  readonly onBack: () => void
}

/** Plays a ding for each right answer, the wrong-answer sound for a miss, and a flourish when someone finishes. */
function useGuessSounds(question: TensQuestion, progress: TensProgress, teamIds: readonly string[]) {
  const count = progress.guesses.length
  const heard = useRef(count)
  useEffect(() => {
    if (count <= heard.current) return
    heard.current = count
    const result = lastGuessResult(question, progress, teamIds)
    if (result.kind === 'miss') playWrong()
    else if (result.kind === 'found') {
      const finished = tensStatus(question, progress, teamIds).winners.length > 0
      if (finished) playCorrect(question.value)
      else playLockIn()
    }
  }, [count, question, progress, teamIds])
}

const winnerLine = (winners: readonly string[], teams: readonly Team[], someoneFinished: boolean) => {
  const names = winners.map((id) => teams.find((t) => t.id === id)?.name ?? id).join(' & ')
  if (winners.length === 0) return 'Nobody found any'
  return someoneFinished ? `${names} found all ten first!` : `${names} found the most!`
}

/**
 * Daily Tens on the TV: each team's ten slots fill in as they find answers (shown as filled slots
 * only, so nobody can copy), with their lives underneath. When the round ends, the whole list
 * is revealed and the winner announced.
 */
export function TensView(props: Props) {
  const { category, question, teams, progress } = props
  const teamIds = teams.map((t) => t.id)
  const status = tensStatus(question, progress, teamIds)
  const entries = tensEntries(question)
  const someoneFinished = status.teams.some((t) => t.finished)
  const awards = status.winners.map((teamId) => ({ teamId, value: question.value }))
  const dialogRef = useRef<HTMLElement>(null)
  const example = question.example ?? question.decoys[0] ?? 'Your pick'
  useGuessSounds(question, progress, teamIds)
  // Countdown music plays for the whole round, from start until it ends.
  useThinkingMusic(progress.started && !status.over)

  useEffect(() => {
    dialogRef.current?.focus()
  }, [])

  const giveOut = () => (awards.length > 0 ? props.onAwardMany(awards) : props.onNobody())
  // Leaving a finished round always pays it out, so the present opens with the winner.
  const back = status.over ? giveOut : props.onBack
  const step = !progress.started ? props.onStart : status.over ? giveOut : props.onEnd

  useRemoteCommands({
    back,
    'tens-start': () => !progress.started && props.onStart(),
    'tens-end': () => progress.started && !status.over && props.onEnd(),
    'give-out': () => status.over && awards.length > 0 && props.onAwardMany(awards),
    nobody: () => status.over && awards.length === 0 && props.onNobody(),
  })
  useHotkeys({ Escape: back, ' ': step, Enter: step })

  const state = !progress.started ? 'Get ready' : status.over ? 'Final' : 'Guessing'

  return (
    <div className="question-backdrop">
      <section
        ref={dialogRef}
        tabIndex={-1}
        className="question tens"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tens-heading"
      >
        <header className="question__header">
          <button type="button" className="button button--ghost" onClick={back}>
            Back to board
          </button>
          <p className="question__category">
            {category.title}
            <span className="question__kind">{question.title}</span>
            <span className="question__value">{question.value}</span>
          </p>
          <span className="tens__state">{state}</span>
        </header>

        <div className="tens__heading">
          <p className="tens__title">{question.title}</p>
          <h2 id="tens-heading" className="tens__prompt">
            {question.prompt}
          </h2>
          {status.over && (
            <p className="tens__winner">{winnerLine(status.winners, teams, someoneFinished)}</p>
          )}
        </div>

        {!progress.started && (
          <TensHowTo size={entries.length} lives={question.lives} value={question.value} example={example} others={question.decoys.filter((d) => d !== example).slice(0, 3)} />
        )}

        {progress.started && (
        <ul className="tens__teams" aria-label="Team progress">
          {status.teams.map((t) => {
            const index = teams.findIndex((x) => x.id === t.teamId)
            const won = status.winners.includes(t.teamId)
            return (
              <li
                key={t.teamId}
                className={`tens-team ${t.out ? 'tens-team--out' : ''} ${won ? 'tens-team--won' : ''}`}
                style={teamStyle(index)}
                aria-label={`${teams[index]?.name}: ${t.found.length} of ${entries.length} found, ${t.livesLeft} lives left`}
              >
                <div className="tens-team__top">
                  <span className="tens-team__name">{teams[index]?.name}</span>
                  <span className="tens-team__count">
                    {t.found.length}/{entries.length}
                  </span>
                </div>
                <ol className="tens-team__slots">
                  {entries.map((e) => {
                    const got = t.found.includes(e.rank)
                    return (
                      <li
                        key={e.rank}
                        className={`tens-slot ${got ? 'tens-slot--found' : ''}`}
                        style={{ '--rank': e.rank } as CSSProperties}
                      >
                        <span className="tens-slot__rank">{e.rank}</span>
                        <span className="tens-slot__text">{status.over ? e.text : got ? '★' : ''}</span>
                      </li>
                    )
                  })}
                </ol>
                <p className="tens-team__lives" aria-hidden="true">
                  {Array.from({ length: question.lives }, (_, i) => (
                    <span key={i} className={i < t.livesLeft ? 'tens-life' : 'tens-life tens-life--lost'}>
                      ♥
                    </span>
                  ))}
                  {t.out && <span className="tens-team__out">Out!</span>}
                  {t.finished && <span className="tens-team__out">All ten!</span>}
                </p>
              </li>
            )
          })}
        </ul>
        )}
      </section>
    </div>
  )
}
