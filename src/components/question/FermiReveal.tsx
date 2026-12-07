import { useEffect, type CSSProperties } from 'react'
import { playLockIn, playReveal } from '../../audio/sounds'
import type { Verdicts } from '../../game/answers'
import { parseGuess } from '../../game/fermi'
import { teamStyle } from '../../game/teams'
import type { FermiQuestion, Team } from '../../game/types'
import { fermiScale, formatShort } from './fermiScale'
import './FermiReveal.css'

/** Time between each team's guess dropping onto the line. */
export const PIN_STAGGER_MS = 700
const ANSWER_PAUSE_MS = 500

interface Props {
  readonly question: FermiQuestion
  readonly teams: readonly Team[]
  readonly submissions: Readonly<Record<string, string>>
  readonly verdicts: Verdicts
}

interface Pin {
  readonly team: Team
  readonly index: number
  readonly guess: number
}

/** Plays a pluck as each guess lands, then a chime as the real answer drops in. */
function useRevealSounds(pinCount: number, answerAt: number) {
  useEffect(() => {
    const timers = [
      ...Array.from({ length: pinCount }, (_, i) => window.setTimeout(playLockIn, i * PIN_STAGGER_MS)),
      window.setTimeout(playReveal, answerAt),
    ]
    return () => timers.forEach((t) => window.clearTimeout(t))
  }, [pinCount, answerAt])
}

/**
 * The Fermi reveal: every team's estimate drops onto a log-scale number line one at a time,
 * then the real answer lands, and the closest guess lights up.
 */
export function FermiReveal({ question, teams, submissions, verdicts }: Props) {
  const pins: Pin[] = teams.flatMap((team, index) => {
    const guess = parseGuess(submissions[team.id] ?? '')
    return guess !== null && guess > 0 ? [{ team, index, guess }] : []
  })
  const missing = teams.filter((t) => !pins.some((p) => p.team.id === t.id))
  const scale = fermiScale([question.numericAnswer, ...pins.map((p) => p.guess)])
  const answerAt = pins.length * PIN_STAGGER_MS + ANSWER_PAUSE_MS
  useRevealSounds(pins.length, answerAt)

  const left = (value: number) => ({ left: `${scale.at(value) * 100}%` })
  const winners = pins.filter((p) => verdicts[p.team.id]?.correct)

  return (
    <div className="fermi-result" style={{ '--answer-delay': `${answerAt}ms` } as CSSProperties}>
      <figure
        className="fermi-reveal"
        aria-label={`Guesses compared with the answer, ${formatShort(question.numericAnswer)}`}
      >
        <div className="fermi-line">
          {scale.ticks.map((tick) => (
            <span key={tick.label} className="fermi-line__tick" style={{ left: `${tick.at * 100}%` }}>
              <span className="fermi-line__tick-label">{tick.label}</span>
            </span>
          ))}
  
          {pins.map((pin, order) => {
            const won = verdicts[pin.team.id]?.correct ?? false
            return (
              <span
                key={pin.team.id}
                className={`fermi-pin ${won ? 'fermi-pin--closest' : ''}`}
                style={{ ...teamStyle(pin.index), ...left(pin.guess), '--i': order, '--lane': pin.index } as CSSProperties}
              >
                <span className="fermi-pin__label">
                  {pin.team.name}
                  <strong>{formatShort(pin.guess)}</strong>
                  <span className="fermi-pin__detail">{won ? 'Closest!' : verdicts[pin.team.id]?.detail}</span>
                </span>
                <span className="fermi-pin__stem" />
                <span className="fermi-pin__dot" />
              </span>
            )
          })}
  
          <span className="fermi-answer" style={left(question.numericAnswer)}>
            <span className="fermi-answer__star" aria-hidden="true">
              ★
            </span>
            <span className="fermi-answer__label">
              {formatShort(question.numericAnswer)}
              {question.unit && <span className="fermi-answer__unit"> {question.unit}</span>}
            </span>
          </span>
        </div>
        {missing.length > 0 && (
          <figcaption className="fermi-reveal__missing">No guess: {missing.map((t) => t.name).join(', ')}</figcaption>
        )}
      </figure>
      <WinnerCallout winners={winners} answer={question.numericAnswer} />
      {question.napkin && question.napkin.length > 0 && <NapkinMath steps={question.napkin} />}
    </div>
  )
}

/** Says plainly who was closest, once the answer has landed. */
function WinnerCallout({ winners, answer }: { winners: readonly Pin[]; answer: number }) {
  if (winners.length === 0) return <p className="fermi-callout">No guesses this time</p>
  const names = winners.map((w) => w.team.name).join(' & ')
  return (
    <p className="fermi-callout" style={teamStyle(winners[0].index)}>
      <span className="fermi-callout__who">{winners.length > 1 ? `${names} tied for closest!` : `${names} was closest!`}</span>
      <span className="fermi-callout__how">
        {winners.map((w) => formatShort(w.guess)).join(' / ')} vs. {formatShort(answer)}
      </span>
    </p>
  )
}

/** The working-out, written on a napkin, one step at a time. */
function NapkinMath({ steps }: { steps: readonly string[] }) {
  return (
    <section className="napkin">
      <h3 className="napkin__title">Napkin math</h3>
      <ol className="napkin__steps" aria-label="Napkin math">
        {steps.map((step, i) => (
          <li key={step} className="napkin__step" style={{ '--step': i } as CSSProperties}>
            {step}
          </li>
        ))}
      </ol>
    </section>
  )
}
