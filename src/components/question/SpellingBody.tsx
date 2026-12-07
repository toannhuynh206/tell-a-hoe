import type { CSSProperties } from 'react'
import { maskWord } from '../../game/mask'
import type { SpellingQuestion } from '../../game/types'

interface Props {
  readonly question: SpellingQuestion
  readonly revealed: boolean
}

/**
 * Kept simple: the host reads the word from the remote, and the clues on the TV blank it out
 * so the room can't read the spelling. The host reveals it from the remote at the end.
 */
export function SpellingBody({ question, revealed }: Props) {
  if (revealed) {
    // Each word is its own unbreakable group (so "hors d'oeuvres" shows a gap and wraps between
    // words), with one running index so the letters still pop in left to right.
    const words = question.prompt.toUpperCase().split(/\s+/)
    const starts = words.map((_, w) => words.slice(0, w).join('').length)
    return (
      <p className="spelling__word" aria-label={question.prompt}>
        {words.map((word, w) => (
          <span key={w} className="spelling__group" aria-hidden="true">
            {[...word].map((letter, i) => (
              <span key={i} className="spelling__letter" style={{ '--i': starts[w] + i } as CSSProperties}>
                {letter}
              </span>
            ))}
          </span>
        ))}
      </p>
    )
  }

  return (
    <div className="spelling">
      <p className="question__prompt">Spell the word.</p>
      <dl className="spelling__clues">
        <dt>Definition</dt>
        <dd>{maskWord(question.definition, question.prompt)}</dd>
        <dt>Sentence</dt>
        <dd>{maskWord(question.sentence, question.prompt)}</dd>
      </dl>
    </div>
  )
}
