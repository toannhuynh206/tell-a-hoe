import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { SpellingQuestion } from '../../game/types'
import { SpellingBody } from './SpellingBody'

const horsDoeuvres: SpellingQuestion = {
  id: 'spelling-400',
  kind: 'spelling',
  value: 400,
  prompt: "hors d'oeuvres",
  answer: "H-O-R-S  D-'-O-E-U-V-R-E-S",
  definition: 'Small bites served before the main meal.',
  sentence: "The hors d'oeuvres were gone before the host said hello.",
}

describe('SpellingBody', () => {
  it('blanks a two-word answer out of the clues', () => {
    render(<SpellingBody question={horsDoeuvres} revealed={false} />)
    expect(screen.getByText('The _____ were gone before the host said hello.')).toBeInTheDocument()
  })

  it('reveals each word as its own group, so a space shows and lines only break between words', () => {
    render(<SpellingBody question={horsDoeuvres} revealed />)
    const word = screen.getByLabelText("hors d'oeuvres")
    const groups = word.querySelectorAll('.spelling__group')
    expect([...groups].map((g) => g.textContent)).toEqual(['HORS', "D'OEUVRES"])
  })
})
