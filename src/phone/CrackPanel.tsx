import { useState, type FormEvent } from 'react'
import { crackAnswerId } from '../game/crack'
import { MAX_ANSWER_LENGTH, type CrackView, type PublicQuestion } from '../shared/protocol'
import type { PhoneParty } from './usePhoneParty'
import { LadderPad } from './LadderPad'
import '../components/crack/subjects.css'

interface Props {
  readonly question: PublicQuestion
  readonly teamId: string
  readonly party: PhoneParty
}

type Subject = CrackView['subjects'][number]

/** All four answers in one form; nothing is sent until Lock it in, and then all four go together. */
function CrackForm({ question, subjects, onLocked, party }: { question: PublicQuestion; subjects: readonly Subject[]; onLocked: (answers: Readonly<Record<string, string>>) => void; party: PhoneParty }) {
  const [answers, setAnswers] = useState<Readonly<Record<string, string>>>({})
  // Out-loud subjects have nothing to type; the rest all need an answer.
  const typed = subjects.filter((s) => !s.aloud && !s.ladder)
  const trimmed = Object.fromEntries(typed.map((s) => [s.subject, (answers[s.subject] ?? '').trim()]))
  const ready = typed.every((s) => trimmed[s.subject] !== '')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!ready) return
    typed.forEach((s) => party.answer(crackAnswerId(question.id, s.subject), trimmed[s.subject]))
    onLocked(trimmed)
  }

  return (
    <form className="crack-phone__form" onSubmit={submit}>
      {subjects.map((s) =>
        s.ladder ? (
          <div key={s.subject} className={`crack-phone__field crack--${s.subject}`}>
            <span className="crack-phone__subject">Math Ladder · {s.points}</span>
            <span className="crack-phone__prompt">Daily Double! Comes last, after the other three are revealed.</span>
          </div>
        ) : s.aloud ? (
          <div key={s.subject} className={`crack-phone__field crack--${s.subject}`}>
            <span className="crack-phone__subject">{s.label}</span>
            <span className="crack-phone__prompt">{s.prompt}</span>
            <strong className="crack-phone__aloud">Out loud: send up your representative.</strong>
          </div>
        ) : (
          <label key={s.subject} className={`crack-phone__field crack--${s.subject}`}>
            <span className="crack-phone__subject">{s.label}</span>
            <span className="crack-phone__prompt">{s.prompt}</span>
            <input
              className="answer__input crack-phone__input"
              aria-label={`${s.label}: ${s.prompt}`}
              value={answers[s.subject] ?? ''}
              maxLength={MAX_ANSWER_LENGTH}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              onChange={(e) => setAnswers({ ...answers, [s.subject]: e.target.value })}
            />
          </label>
        ),
      )}
      <button type="submit" className="button button--primary answer__submit" disabled={!ready}>
        Lock it in
      </button>
      {!ready && <p className="phone__hint crack-phone__hint">Answer every box to lock in. Not sure? Take a guess!</p>}
    </form>
  )
}

function resultLine(s: Subject, teamId: string, teamName: (id: string) => string): string {
  if (!s.revealed) return 'Watch the TV…'
  if (s.winners.includes(teamId)) return `You snagged it! +${s.points}`
  return s.winners.length > 0 ? `${s.winners.map(teamName).join(' & ')} got it` : 'Nobody got it'
}

/** Trivia Crack on the captain's phone: four answers, one Lock it in, then the results as they're revealed. */
export function CrackPanel({ question, teamId, party }: Props) {
  const [mine, setMine] = useState<Readonly<Record<string, string>> | null>(null)
  const crack = question.crack
  if (!crack) return null
  const teamName = (id: string) => party.view?.teams.find((t) => t.id === id)?.name ?? id

  if (crack.stage === 'ready') {
    return (
      <section className="phone-question" aria-label="About to start">
        <p className="phone__big">Trivia Crack is about to start!</p>
        <p className="phone__message">
          Four questions (Math, Science, Geography, History), {crack.piece} points each. You'll answer all four, then lock them in.
        </p>
      </section>
    )
  }

  const locked = mine !== null || crack.locked.includes(teamId)

  if (crack.stage === 'answering') {
    return (
      <section className="phone-question crack-phone" aria-labelledby="crack-phone-heading">
        <h2 id="crack-phone-heading" className="phone-question__meta">
          {question.prompt} for {question.value}
        </h2>
        {locked ? (
          <>
            <p className="phone__big">Locked in!</p>
            {mine && (
              <ul className="crack-phone__mine" aria-label="Your answers">
                {crack.subjects.map((s) => (
                  <li key={s.subject} className={`crack--${s.subject}`}>
                    <span className="crack-phone__subject">{s.label}</span>
                    <span>{s.aloud ? 'Out loud' : mine[s.subject]}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="phone__message">Waiting for the other teams.</p>
          </>
        ) : (
          <CrackForm question={question} subjects={crack.subjects} party={party} onLocked={setMine} />
        )}
      </section>
    )
  }

  if (crack.stage === 'ladder' && crack.ladder) {
    return (
      <section className="phone-question crack-phone" aria-label="Math Ladder">
        <p className="phone__big">Daily Double: Math Ladder!</p>
        {crack.ladder.state === 'climbing' ? (
          <LadderPad questionId={question.id} teamId={teamId} ladder={crack.ladder} party={party} />
        ) : (
          <p className="phone__message">
            Hand this phone to your fastest math person. Same sums for every team, {crack.ladder.seconds} seconds, highest climber
            wins {crack.ladder.points}. Get ready…
          </p>
        )}
      </section>
    )
  }

  return (
    <section className="phone-question crack-phone" aria-labelledby="crack-phone-heading">
      <h2 id="crack-phone-heading" className="phone-question__meta">
        {question.prompt} for {question.value}
      </h2>
      <ul className="crack-phone__results" aria-label="Results">
        {crack.subjects.map((s) => (
          <li key={s.subject} className={`crack--${s.subject} ${s.winners.includes(teamId) ? 'crack-phone__won' : ''}`}>
            <span className="crack-phone__subject">{s.ladder ? 'Math Ladder' : s.label}</span>
            {s.answer && <strong className="crack-phone__answer">{s.answer}</strong>}
            <span className="crack-phone__line">{resultLine(s, teamId, teamName)}</span>
          </li>
        ))}
      </ul>
      <p className="sled-score">
        Your Trivia Crack points: <strong>{crack.totals[teamId] ?? 0}</strong>
      </p>
    </section>
  )
}
