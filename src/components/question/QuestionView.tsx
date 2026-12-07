import { useCallback, useEffect, useMemo, useRef } from 'react'
import { playReveal, playTick, playTimeUp } from '../../audio/sounds'
import { stopSpeaking } from '../../audio/speech'
import { scoreSubmissions } from '../../game/answers'
import type { BarsQuestion, Category, CrackQuestion, EventQuestion, Question, SledQuestion, Team, TensQuestion } from '../../game/types'
import { useCountdown } from '../../hooks/useCountdown'
import { useHotkeys } from '../../hooks/useHotkeys'
import { useThinkingMusic } from '../../hooks/useThinkingMusic'
import { useRemoteCommands, useReportTimer } from '../../remote/commandBus'
import { currentAnswerer } from '../../party/liveRound'
import type { HostParty } from '../../party/useHostParty'
import { AwardPanel, type Award } from './AwardPanel'
import { FermiReveal } from './FermiReveal'
import { SpellingBody } from './SpellingBody'
import { SubmissionsPanel } from './SubmissionsPanel'
import { TimerButton } from './TimerButton'
import './QuestionView.css'

const TICK_WARNING_SECONDS = 5

/** Every question kind except Sled Runs, which have their own screen. */
export type PlainQuestion = Exclude<Question, SledQuestion | EventQuestion | TensQuestion | BarsQuestion | CrackQuestion>

const KIND_LABELS: Readonly<Record<PlainQuestion['kind'], string | null>> = {
  standard: null,
  fermi: 'Estimate',
  spelling: 'Spelling',
}

export type LiveControls = Pick<HostParty, 'round' | 'connectedTeamIds' | 'reveal' | 'markMissed' | 'setSubmission'>

interface Props {
  readonly category: Category
  readonly question: PlainQuestion
  readonly teams: readonly Team[]
  readonly timerSeconds: number
  readonly autoStartTimer: boolean
  /** Turn order for answering out loud: the team that picked first. */
  readonly answerOrder: readonly string[]
  readonly live: LiveControls
  readonly onAward: (teamId: string) => void
  readonly onAwardMany: (awards: readonly Award[]) => void
  readonly onMiss: (teamId: string) => void
  readonly onNobody: () => void
  readonly onBack: () => void
}

export function QuestionView(props: Props) {
  const { category, question, teams, timerSeconds, live } = props
  const { round } = live
  const dialogRef = useRef<HTMLElement>(null)

  useEffect(() => {
    dialogRef.current?.focus()
  }, [])

  // Spelling needs quiet to concentrate: the timer runs, with no music or ticking, just the buzzer.
  const quiet = question.kind === 'spelling'
  const timer = useCountdown(timerSeconds, {
    autoStart: props.autoStartTimer,
    onTick: useCallback((left: number) => !quiet && left <= TICK_WARNING_SECONDS && playTick(), [quiet]),
    onDone: playTimeUp,
  })
  useThinkingMusic(timer.running && !quiet)

  const verdicts = useMemo(
    () => (round.revealed ? scoreSubmissions(question, round.submissions) : {}),
    [question, round.revealed, round.submissions],
  )
  const autoAwards: Award[] = Object.entries(verdicts)
    .filter(([, v]) => v.points > 0)
    .map(([teamId, v]) => ({ teamId, value: v.points }))

  const reveal = () => {
    if (round.revealed) return
    live.reveal()
    timer.reset()
    // The Fermi reveal plays its own sounds as the guesses land.
    if (question.kind !== 'fermi') playReveal()
  }

  const leave = (action: () => void) => () => {
    stopSpeaking()
    action()
  }

  const isFermi = question.kind === 'fermi'
  // Fermi: the closest team(s) get the points (ties all score). No point buttons on the TV;
  // after the reveal, Space or the remote's "Give out points" pays it out.
  const giveOut = leave(() => (autoAwards.length > 0 ? props.onAwardMany(autoAwards) : props.onNobody()))

  // Fermi: once every team's phone has locked in, plot the guesses straight away.
  const everyoneIn = isFermi && !round.revealed && teams.length > 0 && teams.every((t) => round.locked.includes(t.id))
  const revealRef = useRef(reveal)
  useEffect(() => {
    revealRef.current = reveal
  })
  useEffect(() => {
    if (everyoneIn) revealRef.current()
  }, [everyoneIn])

  const miss = (teamId: string) => {
    live.markMissed(teamId)
    props.onMiss(teamId)
  }

  useReportTimer(timer)
  useRemoteCommands({
    back: leave(props.onBack),
    timer: timer.toggle,
    reveal,
    award: ({ teamId }) => leave(() => props.onAward(teamId))(),
    wrong: ({ teamId }) => miss(teamId),
    nobody: leave(props.onNobody),
    'give-out': () => autoAwards.length > 0 && leave(() => props.onAwardMany(autoAwards))(),
  })

  useHotkeys({
    Escape: leave(props.onBack),
    ' ': isFermi && round.revealed ? giveOut : reveal,
    Enter: isFermi && round.revealed ? giveOut : reveal,
    t: timer.toggle,
    // "Nobody got it" lives on the host remote; N is the laptop fallback.
    n: leave(props.onNobody),
    // Wrong also lives on the remote; W marks whoever's turn it is.
    w: () => {
      const up = currentAnswerer(props.answerOrder, round.missed)
      if (up && !round.revealed && !isFermi) miss(up)
    },
    ...(isFermi ? {} : Object.fromEntries(teams.map((t, i) => [String(i + 1), leave(() => props.onAward(t.id))]))),
  })

  const kindLabel = KIND_LABELS[question.kind]
  // Spelling spells itself out and Fermi has its own reveal; the rest show the answer text.
  const showsAnswerText = question.kind === 'standard'

  return (
    <div className="question-backdrop">
      <section
        ref={dialogRef}
        tabIndex={-1}
        className={`question question--${question.kind} ${round.revealed ? 'question--revealed' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="question-heading"
      >
        <header className="question__header">
          <button type="button" className="button button--ghost" onClick={leave(props.onBack)}>
            Back to board
          </button>
          <h2 id="question-heading" className="question__category">
            {category.title}
            {kindLabel && <span className="question__kind">{kindLabel}</span>}
            <span className="question__value">{question.value}</span>
          </h2>
          <TimerButton timer={timer} total={timerSeconds} />
        </header>

        <div className="question__body">
          {question.kind === 'spelling' ? (
            <SpellingBody question={question} revealed={round.revealed} />
          ) : (
            <p className="question__prompt">{question.prompt}</p>
          )}

          {question.kind !== 'fermi' ? null : round.revealed ? (
            <FermiReveal question={question} teams={teams} submissions={round.submissions} verdicts={verdicts} />
          ) : (
            <SubmissionsPanel
              teams={teams}
              round={round}
              verdicts={verdicts}
              connectedTeamIds={live.connectedTeamIds}
              numeric
              onHostSet={live.setSubmission}
            />
          )}

          {/* Revealed from the host remote (or Space on the laptop), so there's no button here. */}
          {round.revealed && showsAnswerText && (
            <p className="question__answer" aria-live="polite">
              {question.answer}
            </p>
          )}
        </div>

        {/* Fermi pays the closest team; spelling is scored from the host remote. */}
        {!isFermi && question.kind !== 'spelling' && (
        <AwardPanel
          teams={teams}
          value={question.value}
          missed={round.missed}
          up={round.revealed ? null : currentAnswerer(props.answerOrder, round.missed)}
          autoAwards={autoAwards}
          onAward={(teamId) => leave(() => props.onAward(teamId))()}
          onAwardMany={(awards) => leave(() => props.onAwardMany(awards))()}
        />
        )}
      </section>
    </div>
  )
}
