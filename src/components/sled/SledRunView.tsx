import { useEffect, useRef } from 'react'
import { playSlide, playTick, playTimeUp, playWipeout } from '../../audio/sounds'
import { MAX_RUN_POINTS, nextToShow, sledAwards, sledStage, sledStandings } from '../../game/sled'
import type { Category, SledProgress, SledQuestion, Team, TrailTier } from '../../game/types'
import { useCountdown } from '../../hooks/useCountdown'
import { useHotkeys } from '../../hooks/useHotkeys'
import { useThinkingMusic } from '../../hooks/useThinkingMusic'
import { useRemoteCommands, useReportTimer } from '../../remote/commandBus'
import type { Award } from '../question/AwardPanel'
import type { LiveControls } from '../question/QuestionView'
import { TimerButton } from '../question/TimerButton'
import { Mountain, type Racer } from './Mountain'
import { RaceBoard, SledFinal, SledIntro } from './SledParts'
import { slideMs } from './slide'
import '../question/QuestionView.css'
import './sled.css'

const TICK_WARNING_SECONDS = 5

interface Props {
  readonly category: Category
  readonly question: SledQuestion
  readonly teams: readonly Team[]
  readonly progress: SledProgress
  readonly timerSeconds: number
  readonly autoStartTimer: boolean
  readonly live: LiveControls
  /** Answering is over (time's up): record everyone's answers, still hidden. */
  readonly onReveal: (stage: number, answers: Readonly<Record<string, string>>) => void
  /** Reveal one team's answer; its sledder slides down. */
  readonly onShow: (teamId: string) => void
  /** Leave the intro screen and start run 1. */
  readonly onStart: () => void
  /** The host scored an unlisted answer on this trail. */
  readonly onRate: (stage: number, teamId: string, tier: TrailTier) => void
  /** The host accepted a close answer as the listed answer `text`. */
  readonly onCorrect: (stage: number, teamId: string, text: string) => void
  readonly onNext: () => void
  readonly onAwardMany: (awards: readonly Award[]) => void
  readonly onNobody: () => void
  readonly onBack: () => void
}

/** The countdown for one run. When it runs out, answering closes. */
function RunTimer({ seconds, autoStart, onDone }: { seconds: number; autoStart: boolean; onDone: () => void }) {
  const timer = useCountdown(seconds, {
    autoStart,
    onTick: (left) => left <= TICK_WARNING_SECONDS && playTick(),
    onDone: () => {
      playTimeUp()
      onDone()
    },
  })
  useHotkeys({ t: timer.toggle })
  useRemoteCommands({ timer: timer.toggle })
  useReportTimer(timer)
  useThinkingMusic(timer.running)
  return <TimerButton timer={timer} total={seconds} />
}

/**
 * Sled Run on the TV. The hill is the show:
 * 1. Answering: the question and timer. Teams submit on their phones until time's up.
 * 2. Revealing: every answer starts hidden. Each time the host reveals one, that team's card
 *    flips and its sledder slides down the hill, further (and longer) for a rarer answer.
 * 3. After the last run, the furthest sledder wins the tile.
 */
export function SledRunView(props: Props) {
  const { category, question, teams, progress, live } = props
  const { index, finished, revealed, intro } = sledStage(question, progress)
  const teamIds = teams.map((t) => t.id)
  const standings = sledStandings(question, progress, teamIds)
  const awards = finished ? sledAwards(question, progress, teamIds) : []
  const next = nextToShow(question, progress, teamIds)
  const allShown = revealed && !finished && next === null
  const dialogRef = useRef<HTMLElement>(null)

  useEffect(() => {
    dialogRef.current?.focus()
  }, [])

  const closeAnswers = () => {
    if (revealed) return
    props.onReveal(index, { ...live.round.submissions })
    live.reveal()
  }

  // Once every team has locked in, there's nothing left to wait for: close answering, which stops
  // the timer and music, and hand over to the host to reveal.
  const everyoneIn = !intro && !revealed && !finished && teams.every((t) => live.round.locked.includes(t.id))
  const closeRef = useRef(closeAnswers)
  useEffect(() => {
    closeRef.current = closeAnswers
  })
  useEffect(() => {
    if (everyoneIn) closeRef.current()
  }, [everyoneIn])

  const showNext = () => {
    if (!next) return
    const result = sledStandings(question, { ...progress, shown: [...progress.shown, next] }, teamIds).find(
      (s) => s.teamId === next,
    )?.results[index]
    props.onShow(next)
    if (result?.outcome === 'wipeout') playWipeout()
    else playSlide(result?.points ?? 0, slideMs(result?.points ?? 0) / 1000)
  }

  const advance = () => {
    if (allShown) props.onNext()
  }

  const giveOut = () => (awards.length > 0 ? props.onAwardMany(awards) : props.onNobody())
  // Leaving a finished race always pays it out, so the present opens with the winner.
  const back = finished ? giveOut : props.onBack

  useRemoteCommands({
    back,
    'sled-start': () => intro && props.onStart(),
    reveal: () => !intro && closeAnswers(),
    'sled-show': showNext,
    'sled-next': advance,
    'sled-rate': ({ teamId, tier }) => revealed && !finished && progress.shown.includes(teamId) && props.onRate(index, teamId, tier),
    'sled-correct': ({ teamId }) => {
      const suggestion = standings.find((s) => s.teamId === teamId)?.results[index]?.suggestion
      if (revealed && !finished && progress.shown.includes(teamId) && suggestion) props.onCorrect(index, teamId, suggestion.text)
    },
    'give-out': () => finished && awards.length > 0 && props.onAwardMany(awards),
    nobody: () => finished && awards.length === 0 && props.onNobody(),
  })

  // Space does the next thing: close answering, reveal the next team, start the next run, or give out points.
  const step = intro ? props.onStart : !revealed ? closeAnswers : finished ? giveOut : next ? showNext : advance
  useHotkeys({ Escape: back, ' ': step, Enter: step })

  // Every race starts at the top: a sledder sits as far down as this race's answer took it.
  const racers: Racer[] = standings.map((s) => {
    const latest = s.results[index]
    const points = finished ? 0 : (latest?.points ?? 0)
    return {
      team: teams.find((t) => t.id === s.teamId) as Team,
      index: teams.findIndex((t) => t.id === s.teamId),
      progress: points / MAX_RUN_POINTS,
      slideMs: slideMs(points),
      wipeoutKey: revealed && !finished && latest?.outcome === 'wipeout' ? `${index}` : null,
    }
  })

  const mountainName = question.runs[index].mountain
  // "the Matterhorn" reads as a name on the flag: "The Matterhorn".
  const flagName = mountainName.charAt(0).toUpperCase() + mountainName.slice(1)

  const status = intro ? 'Get ready' : finished ? 'Final' : revealed ? "Time's up" : null

  return (
    <div className="question-backdrop">
      <section
        ref={dialogRef}
        tabIndex={-1}
        className="question sled-run"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sled-heading"
      >
        <header className="question__header">
          <button type="button" className="button button--ghost" onClick={back}>
            Back to board
          </button>
          <h2 id="sled-heading" className="question__category">
            {category.title}
            <span className="question__kind">{question.title}</span>
            <span className="question__value">{question.value}</span>
          </h2>
          {status ? (
            <span className="sled-run__count">{status}</span>
          ) : (
            <RunTimer key={index} seconds={props.timerSeconds} autoStart={props.autoStartTimer} onDone={closeAnswers} />
          )}
        </header>

        <div className="sled-run__question">
          {intro ? (
            <h3 className="sled-run__title">{question.title}</h3>
          ) : finished ? (
            <p className="sled-run__prompt">Final standings</p>
          ) : (
            <>
              <p className="sled-run__run">
                Race {index + 1} of {question.runs.length} on {mountainName}
              </p>
              <p className="sled-run__prompt">{question.runs[index].prompt}</p>
            </>
          )}
        </div>

        <div className="sled-run__hill">
          {/* A fresh mountain each race, so the sledders start back at the top instead of sliding up. */}
          <Mountain key={finished ? 'final' : index} racers={racers} summit={intro || finished ? 'Summit' : flagName} />
        </div>

        {intro ? (
          <SledIntro runs={question.runs.length} value={question.value} />
        ) : finished ? (
          <SledFinal teams={teams} standings={standings} awards={awards} />
        ) : (
          <RaceBoard
            teams={teams}
            standings={standings}
            stage={index}
            closed={revealed}
            answers={progress.answers[index] ?? {}}
            submitted={live.round.locked}
            slideMsFor={slideMs}
          />
        )}
      </section>
    </div>
  )
}
