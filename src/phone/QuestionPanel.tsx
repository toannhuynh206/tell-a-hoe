import { useState, type FormEvent } from 'react'
import { parseGuess } from '../game/fermi'
import { MAX_ANSWER_LENGTH, type PublicQuestion } from '../shared/protocol'
import { TensPanel } from './TensPanel'
import { CrackPanel } from './CrackPanel'
import type { PhoneParty } from './usePhoneParty'

interface Props {
  readonly question: PublicQuestion
  readonly teamId: string
  readonly party: PhoneParty
}

/** Answering out loud, in turn: tells this team whether it's up, waiting, or out. */
function TurnPanel({ question, teamId, party }: Props) {
  const teamName = (id: string) => party.view?.teams.find((t) => t.id === id)?.name ?? 'Another team'
  const { answering } = question

  if (question.missed.includes(teamId)) return <p className="phone__message">Your team missed this one.</p>
  if (answering === teamId) return <p className="phone__big phone__floor">Your turn! Say your answer out loud.</p>
  if (!answering) return <p className="phone__message">Waiting for the host.</p>

  const stillIn = question.answerOrder.filter((id) => !question.missed.includes(id))
  const next = stillIn[stillIn.indexOf(answering) + 1]
  return (
    <p className="phone__message">
      {teamName(answering)} is answering.{next === teamId ? " You're next if they miss." : ''}
    </p>
  )
}

function AnswerPanel({ question, teamId, party }: Props) {
  const [text, setText] = useState('')
  const numeric = question.inputMode === 'number'
  const lockedText = party.sent[question.id]?.answer
  const trimmed = text.trim()
  const invalid = numeric && trimmed !== '' && parseGuess(trimmed) === null

  if (lockedText !== undefined || question.submitted.includes(teamId)) {
    return <p className="phone__big">Locked in{lockedText ? `: ${lockedText}` : ''}</p>
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (trimmed && !invalid) party.answer(question.id, trimmed)
  }

  return (
    <form className="answer" onSubmit={submit}>
      <label className="answer__label" htmlFor="answer">
        {numeric ? 'Your estimate' : 'Your answer'}
        {question.unit && <span className="phone__hint"> ({question.unit})</span>}
      </label>
      <input
        id="answer"
        className="answer__input"
        value={text}
        maxLength={MAX_ANSWER_LENGTH}
        inputMode={numeric ? 'decimal' : 'text'}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        aria-invalid={invalid}
        onChange={(e) => setText(e.target.value)}
      />
      {invalid && <p className="answer__error">Use a number like 1200, 3.5k, or 2m.</p>}
      <button type="submit" className="button button--primary answer__submit" disabled={!trimmed || invalid}>
        Lock it in
      </button>
    </form>
  )
}

function Result({ question, teamId }: Omit<Props, 'party'>) {
  const verdict = question.verdicts?.[teamId]
  return (
    <div className="result">
      {question.answer && (
        <p className="result__answer">
          <span className="phone__hint">Answer</span>
          {question.answer}
        </p>
      )}
      {question.explanation.length > 0 && (
        <ol className="phone-napkin" aria-label="Napkin math">
          {question.explanation.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      )}
      {verdict && (
        <p className={`phone__big ${verdict.correct ? 'result--right' : 'result--wrong'}`}>
          {verdict.points > 0 ? `+${verdict.points}! ` : ''}
          {verdict.detail}
        </p>
      )}
    </div>
  )
}

/** Sled Race: this team's points so far. */
function SledScore({ question, teamId }: Omit<Props, 'party'>) {
  if (!question.sled) return null
  return (
    <p className="sled-score">
      Your Sled Race points: <strong>{question.sled.points[teamId] ?? 0}</strong>
    </p>
  )
}

export function QuestionPanel(props: Props) {
  const { question } = props
  if (question.kind === 'tens') return <TensPanel question={question} teamId={props.teamId} party={props.party} />
  if (question.kind === 'crack') return <CrackPanel question={question} teamId={props.teamId} party={props.party} />
  if (question.kind === 'event' || question.kind === 'bars') {
    return (
      <section className="phone-question" aria-label={question.prompt ?? 'Game'}>
        <p className="phone__big">{question.prompt}</p>
        <ul className="phone-question__clues">
          {question.clues.map((clue) => (
            <li key={clue}>{clue}</li>
          ))}
        </ul>
        <p className="phone__message">Eyes on the TV. Good luck!</p>
      </section>
    )
  }
  if (question.sled?.intro) {
    return (
      <section className="phone-question" aria-label="About to start">
        <p className="phone__big">{question.prompt} is about to start!</p>
        <p className="phone__message">Listen to the host. Your team will type an answer for each run.</p>
      </section>
    )
  }
  // Sled Run: after time's up, a team's result stays secret until the host reveals it on the TV.
  const waitingForReveal =
    question.kind === 'sled' && question.revealed && !question.sled?.finished && !question.verdicts?.[props.teamId]
  return (
    <section className="phone-question" aria-labelledby="phone-question-heading">
      <h2 id="phone-question-heading" className="phone-question__meta">
        {question.category} for {question.value}
      </h2>
      <p className="phone-question__prompt">{question.prompt ?? 'Listen for the word, then spell it out loud on your turn.'}</p>
      {question.clues.length > 0 && (
        <ul className="phone-question__clues">
          {question.clues.map((clue) => (
            <li key={clue}>{clue}</li>
          ))}
        </ul>
      )}
      <SledScore question={question} teamId={props.teamId} />
      {waitingForReveal ? (
        <p className="phone__big phone__floor">Time's up! Watch the TV for your answer.</p>
      ) : question.revealed ? (
        <Result question={question} teamId={props.teamId} />
      ) : question.inputMode === 'none' ? (
        <TurnPanel {...props} />
      ) : (
        <AnswerPanel {...props} />
      )}
    </section>
  )
}
