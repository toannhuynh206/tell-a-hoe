import { useState, type FormEvent } from 'react'
import type { PublicQuestion } from '../shared/protocol'
import type { PhoneParty } from './usePhoneParty'

interface Props {
  readonly question: PublicQuestion
  readonly teamId: string
  readonly party: PhoneParty
}

/** Lower case, no accents or spaces, so "pina" finds "Piña Colada". */
const foldText = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')

/** Daily Tens on the captain's phone: tap a guess from the picker and lock it in, until all ten are found or lives run out. */
export function TensPanel({ question, teamId, party }: Props) {
  const [choice, setChoice] = useState('')
  const [search, setSearch] = useState('')
  const tens = question.tens
  if (!tens) return null
  const mine = tens.teams[teamId]
  const found = new Map((mine?.found ?? []).map((f) => [f.rank, f.text]))
  const foundTexts = new Set(found.values())
  const teamName = (id: string) => party.view?.teams.find((t) => t.id === id)?.name ?? id

  if (!tens.started) {
    return (
      <section className="phone-question" aria-label="About to start">
        <p className="phone__big">Daily Tens is about to start!</p>
        <p className="phone__message">
          Find all {tens.size} on the list. Each wrong guess costs a life, and you have {tens.lives}.
        </p>
      </section>
    )
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!choice || foundTexts.has(choice)) return
    party.answer(question.id, choice)
    setChoice('')
    setSearch('')
  }

  const canGuess = !tens.over && mine && !mine.finished && !mine.out
  const needle = foldText(search)
  const shownWords = (tens.wordBank ?? []).filter((word) => foldText(word).includes(needle))

  return (
    <section className="phone-question tens-phone" aria-labelledby="tens-phone-heading">
      <h2 id="tens-phone-heading" className="phone-question__prompt">
        {question.prompt}
      </h2>

      <p className="tens-phone__status">
        <span aria-label={`${mine?.livesLeft ?? 0} lives left`}>
          {Array.from({ length: tens.lives }, (_, i) => (
            <span key={i} className={i < (mine?.livesLeft ?? 0) ? 'tens-life' : 'tens-life tens-life--lost'}>
              ♥
            </span>
          ))}
        </span>
        <strong>
          {found.size}/{tens.size} found
        </strong>
      </p>

      {tens.over ? (
        <p className="phone__big phone__floor">
          {tens.winners.length === 0
            ? 'Round over!'
            : tens.winners.includes(teamId)
              ? `You win ${question.value}!`
              : `${tens.winners.map(teamName).join(' & ')} won`}
        </p>
      ) : mine?.out ? (
        <p className="phone__big">Out of lives! Watch the others.</p>
      ) : null}

      {canGuess && (
        <form className="tens-pick" onSubmit={submit}>
          <input
            type="search"
            className="answer__input tens-pick__search"
            aria-label="Search drinks"
            placeholder="Type to search…"
            autoComplete="off"
            autoCorrect="off"
            enterKeyHint="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            // Enter only closes the keyboard: a guess still needs a tap and Lock it in.
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                e.currentTarget.blur()
              }
            }}
          />
          {/* No typing: every option is a big button to tap. Ones already found are greyed out. */}
          <fieldset className="tens-pick__options" role="radiogroup" aria-label="Your guess">
            {shownWords.length === 0 && <p className="tens-pick__empty">No drinks match "{search.trim()}"</p>}
            {shownWords.map((word) => {
              const done = foundTexts.has(word)
              return (
                <label key={word} className={done ? 'tens-pick__option tens-pick__option--found' : 'tens-pick__option'}>
                  <input
                    type="radio"
                    name="tens-guess"
                    value={word}
                    checked={choice === word}
                    disabled={done}
                    aria-label={done ? `${word} (found)` : word}
                    onChange={() => setChoice(word)}
                  />
                  <span>{done ? `✓ ${word}` : word}</span>
                </label>
              )
            })}
          </fieldset>
          <button type="submit" className="button button--primary answer__submit tens-pick__lock" disabled={!choice}>
            {choice ? `Lock in ${choice}` : 'Lock it in'}
          </button>
        </form>
      )}

      <ol className="tens-phone__list" aria-label="Your list">
        {Array.from({ length: tens.size }, (_, i) => {
          const rank = i + 1
          const shown = found.get(rank) ?? (tens.list ? tens.list[i] : null)
          return (
            <li key={rank} className={found.has(rank) ? 'tens-phone__slot tens-phone__slot--found' : 'tens-phone__slot'}>
              <span className="tens-phone__rank">{rank}</span>
              <span>{shown ?? '???'}</span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
