import { useEffect, useState, type FormEvent } from 'react'
import { ladderAnswerId } from '../game/crack'
import { checkRaceAnswer, raceProblem } from '../game/mathRace'
import type { CrackView } from '../shared/protocol'
import type { PhoneParty } from './usePhoneParty'

interface Props {
  readonly questionId: string
  readonly teamId: string
  readonly ladder: NonNullable<CrackView['ladder']>
  readonly party: PhoneParty
}

const vibrate = (ms: number) => {
  if (typeof navigator.vibrate === 'function') navigator.vibrate(ms)
}

/** A rough countdown on the phone, from when it saw the ladder start (the TV keeps the real time). */
function useSecondsLeft(seconds: number): number {
  const [startedAt] = useState(() => Date.now())
  const [now, setNow] = useState(startedAt)
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [])
  return Math.max(0, Math.ceil(seconds - (now - startedAt) / 1000))
}

/**
 * The Math Ladder on the phone: one sum and a number box. It checks the answer itself so a right
 * one moves on instantly, and sends every try so the TV can climb (or slip) the ladder.
 */
export function LadderPad({ questionId, teamId, ladder, party }: Props) {
  const [localStep, setLocalStep] = useState(0)
  const [typed, setTyped] = useState('')
  const [missed, setMissed] = useState(false)
  const left = useSecondsLeft(ladder.seconds)
  // After a refresh, carry on from where the TV says this team is.
  const step = Math.max(localStep, ladder.steps[teamId] ?? 0)
  const problem = raceProblem(questionId, step)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const answer = typed.trim()
    if (answer === '') return
    party.answer(ladderAnswerId(questionId), `${step}:${answer.slice(0, 4)}`)
    setTyped('')
    if (checkRaceAnswer(questionId, step, answer)) {
      setLocalStep(step + 1)
      setMissed(false)
    } else {
      setMissed(true)
      vibrate(120)
    }
  }

  return (
    <form className="ladder-pad" onSubmit={submit}>
      <p className="ladder-pad__top">
        <span>Rung {ladder.heights[teamId] ?? 0}</span>
        <span className="ladder-pad__clock">{left}s</span>
      </p>
      <p className="ladder-pad__sum">{problem.text} =</p>
      <input
        className="answer__input ladder-pad__input"
        aria-label="Your answer"
        value={typed}
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={4}
        autoComplete="off"
        autoFocus
        onChange={(e) => setTyped(e.target.value.replace(/\D/g, ''))}
      />
      <button type="submit" className="button button--primary answer__submit" disabled={typed === ''}>
        Enter
      </button>
      <p className="ladder-pad__hint" aria-live="polite">
        {missed ? 'Not quite. Try again!' : ' '}
      </p>
    </form>
  )
}
