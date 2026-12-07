import { useEffect, useRef } from 'react'
import { playCorrect, playLockIn, playWrong } from '../../audio/sounds'
import { crackStatus, type CrackRound, type CrackStatus } from '../../game/crack'
import type { Category, CrackProgress, CrackQuestion, CrackSubject, Team } from '../../game/types'
import { JourneyReveal } from './JourneyReveal'
import { useJourneyReveal } from './useJourneyReveal'
import { MathLadder } from './MathLadder'
import { useHotkeys } from '../../hooks/useHotkeys'
import { useRaceMusic, useThinkingMusic } from '../../hooks/useThinkingMusic'
import { useRemoteCommands } from '../../remote/commandBus'
import type { Award } from '../question/AwardPanel'
import { CrackCard, CrackCast, CrackLocks, CrackRules, CrackTotals } from './CrackParts'
import '../question/QuestionView.css'
import './subjects.css'
import './crack.css'

interface Props {
  readonly category: Category
  readonly question: CrackQuestion
  readonly teams: readonly Team[]
  /** The team that picked this tile first, then the rest in turn. */
  readonly order: readonly string[]
  readonly progress: CrackProgress
  /** The first Trivia Crack of the game: open on the rules. */
  readonly showRules: boolean
  readonly onStart: () => void
  readonly onClose: () => void
  readonly onMark: (subject: CrackSubject, teamId: string, correct: boolean) => void
  readonly onReveal: () => void
  /** The Math Ladder: start its clock (`at` is now on the TV's clock), and end it when time's up. */
  readonly onLadderStart: (at: number) => void
  readonly onLadderEnd: () => void
  readonly onAwardMany: (awards: readonly Award[]) => void
  readonly onNobody: () => void
  readonly onBack: () => void
}

/** A lock-in ding as each team finishes, and a cheer (or groan) as each subject is revealed. */
function useCrackSounds(status: CrackStatus, revealed: number) {
  const heardLocks = useRef(status.locked.length)
  const heardReveals = useRef(revealed)
  useEffect(() => {
    if (status.locked.length > heardLocks.current) playLockIn()
    heardLocks.current = status.locked.length
  }, [status.locked.length])
  useEffect(() => {
    if (revealed > heardReveals.current) {
      const round = status.rounds[revealed - 1]
      if (round?.winner) playCorrect(status.piece)
      else playWrong()
    }
    heardReveals.current = revealed
  }, [revealed, status.rounds, status.piece])
}

/** "Four questions, 25 points each." or, with a Math Ladder, "Three questions at 100, then a Math Ladder for 300." */
function readyLine(rounds: readonly CrackRound[]): string {
  const ladder = rounds.find((r) => r.ladder)
  const regular = rounds.filter((r) => !r.ladder)
  const count = ['No', 'One', 'Two', 'Three', 'Four'][regular.length] ?? String(regular.length)
  const base = `${count} questions, ${regular[0]?.points ?? 0} points each`
  return ladder ? `${base}, then a Math Ladder for ${ladder.points}.` : `${base}.`
}

const STAGE_LABEL = { ready: 'Get ready', answering: 'Answering', judging: 'Reveal', ladder: 'Daily Double', done: 'Final' } as const

/**
 * Trivia Crack on the TV: four subject cards, each with its buddy. Teams answer all four on
 * their phones; the host calls each answer on the remote, then reveals the subjects one by one.
 */
export function CrackView(props: Props) {
  const { category, question, teams, order, progress } = props
  const status = crackStatus(question, progress, order)
  const dialogRef = useRef<HTMLElement>(null)
  useCrackSounds(status, progress.revealed)
  const climbing = status.ladder?.state === 'climbing'
  useThinkingMusic(status.stage === 'answering')
  useRaceMusic(climbing)
  const journey = useJourneyReveal(question, progress.revealed)

  useEffect(() => {
    dialogRef.current?.focus()
  }, [])

  // Once every team has locked in, answering closes by itself.
  const everyoneIn = status.stage === 'answering' && status.locked.length === teams.length
  const closeRef = useRef(props.onClose)
  useEffect(() => {
    closeRef.current = props.onClose
  })
  useEffect(() => {
    if (everyoneIn) closeRef.current()
  }, [everyoneIn])

  const giveOut = () => (status.awards.length > 0 ? props.onAwardMany(status.awards) : props.onNobody())
  // Revealing moves on from a route map that's still showing.
  const reveal = () => {
    journey.close()
    if (status.canReveal) props.onReveal()
  }
  const startLadder = () => {
    journey.close()
    if (status.ladder?.state === 'waiting' && status.stage === 'ladder') props.onLadderStart(Date.now())
  }
  // Leaving a finished tile always pays it out, so the present opens with the winners.
  const back = status.stage === 'done' ? giveOut : props.onBack
  // Space never ends the ladder early (that's on the remote), so a stray key can't cut it short.
  const steps = { ready: props.onStart, answering: props.onClose, judging: reveal, ladder: climbing ? () => undefined : startLadder, done: giveOut }
  const step = journey.stops ? journey.close : steps[status.stage]

  useRemoteCommands({
    back,
    'crack-start': () => status.stage === 'ready' && props.onStart(),
    'crack-close': () => status.stage === 'answering' && props.onClose(),
    'crack-mark': ({ subject, teamId, correct }) => status.stage === 'judging' && props.onMark(subject, teamId, correct),
    'crack-reveal': reveal,
    'crack-ladder-start': startLadder,
    'crack-ladder-end': () => climbing && props.onLadderEnd(),
    'give-out': () => status.stage === 'done' && status.awards.length > 0 && props.onAwardMany(status.awards),
    nobody: () => status.stage === 'done' && status.awards.length === 0 && props.onNobody(),
  })
  useHotkeys({ Escape: back, ' ': step, Enter: step })

  // The Math Ladder has no typed answers: its line for each team is how high it climbed.
  const answersFor = (round: CrackRound) =>
    Object.fromEntries(
      order.map((teamId) => [
        teamId,
        round.ladder ? `${status.ladder?.heights[teamId] ?? 0} rungs` : (progress.answers[teamId]?.[round.subject] ?? ''),
      ]),
    )

  return (
    <div className="question-backdrop">
      <section ref={dialogRef} tabIndex={-1} className="question crack" role="dialog" aria-modal="true" aria-labelledby="crack-heading">
        <header className="question__header">
          <button type="button" className="button button--ghost" onClick={back}>
            Back to board
          </button>
          <p className="question__category">
            {category.title}
            <span className="question__value">{question.value}</span>
          </p>
          <span className="crack__state">{STAGE_LABEL[status.stage]}</span>
        </header>

        {status.stage === 'ready' ? (
          <div className="crack__intro">
            <h2 id="crack-heading" className="crack__title">
              {question.title}
            </h2>
            <CrackCast rounds={status.rounds} />
            {props.showRules ? (
              <CrackRules value={question.value} piece={status.piece} />
            ) : (
              <p className="crack__ready">
                {readyLine(status.rounds)} Phones ready!
              </p>
            )}
          </div>
        ) : status.stage === 'ladder' && status.ladder ? (
          <>
            <h2 id="crack-heading" className="visually-hidden">
              Math Ladder
            </h2>
            <MathLadder ladder={status.ladder} teams={teams} order={order} onTimeUp={props.onLadderEnd} />
          </>
        ) : (
          <>
            <h2 id="crack-heading" className="visually-hidden">
              {question.title}
            </h2>
            <ol className="crack__grid" aria-label="Questions">
              {status.rounds.map((round, i) => (
                <CrackCard
                  key={round.subject}
                  round={round}
                  stage={status.stage}
                  teams={teams}
                  order={order}
                  answers={answersFor(round)}
                  upNext={status.next === i}
                />
              ))}
            </ol>
            {status.stage === 'answering' && <CrackLocks teams={teams} order={order} locked={status.locked} />}
            {status.stage === 'done' && <CrackTotals teams={teams} order={order} totals={status.totals} value={question.value} />}
          </>
        )}
        {journey.stops && <JourneyReveal stops={journey.stops} onClose={journey.close} />}
      </section>
    </div>
  )
}
