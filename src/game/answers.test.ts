import { describe, expect, it } from 'vitest'
import { editDistance, matchAnswer, normalizeAnswer, scoreSubmissions } from './answers'
import type { FermiQuestion, SledQuestion, SpellingQuestion, StandardQuestion } from './types'

const reindeer = [
  { text: 'Rudolph' },
  { text: 'Blitzen' },
  { text: 'Dancer' },
  { text: 'Prancer' },
  { text: 'Donner', aliases: ['Donder'] },
]

describe('normalizeAnswer', () => {
  it.each([
    ['  The Grinch! ', 'grinch'],
    ["Santa's Workshop", 'santas workshop'],
    ['Crème Brûlée', 'creme brulee'],
    ['a  Christmas   Story', 'christmas story'],
  ])('%j -> %j', (input, expected) => {
    expect(normalizeAnswer(input)).toBe(expected)
  })
})

describe('editDistance', () => {
  it('counts single-character edits', () => {
    expect(editDistance('rudolph', 'rudolph')).toBe(0)
    expect(editDistance('rudolf', 'rudolph')).toBe(2)
    expect(editDistance('dancer', 'prancer')).toBe(2)
    expect(editDistance('', 'abc')).toBe(3)
  })
})

describe('matchAnswer', () => {
  it('matches exactly, by alias, and with small typos', () => {
    expect(matchAnswer('rudolph', reindeer)?.text).toBe('Rudolph')
    expect(matchAnswer('Donder', reindeer)?.text).toBe('Donner')
    expect(matchAnswer('Blitzan', reindeer)?.text).toBe('Blitzen')
  })

  it('prefers the closest answer when typos are ambiguous', () => {
    expect(matchAnswer('prancer', reindeer)?.text).toBe('Prancer')
    expect(matchAnswer('dancer', reindeer)?.text).toBe('Dancer')
  })

  it('rejects answers that are not on the list or too short to fuzz', () => {
    expect(matchAnswer('Frosty', reindeer)).toBeNull()
    expect(matchAnswer('', reindeer)).toBeNull()
    expect(matchAnswer('Elk', [{ text: 'Elf' }])).toBeNull()
  })
})

describe('scoreSubmissions', () => {
  it('gives fermi points to the closest guess, with how far off everyone was', () => {
    const fermi: FermiQuestion = {
      id: 'f',
      kind: 'fermi',
      value: 100,
      prompt: 'p',
      answer: 'a',
      numericAnswer: 1000,
    }
    const results = scoreSubmissions(fermi, { a: '900', b: '5k', c: 'lots' })
    expect(results.a).toEqual({ correct: true, points: 100, detail: '1.1× too low' })
    expect(results.b).toEqual({ correct: false, points: 0, detail: '5.0× too high' })
    expect(results.c).toEqual({ correct: false, points: 0, detail: 'Not a number' })
  })

  it('leaves standard, spelling, and sled questions to the host or their own scoring', () => {
    const q: StandardQuestion = { id: 'q', kind: 'standard', value: 100, prompt: 'p', answer: 'a' }
    const word: SpellingQuestion = { id: 'w', kind: 'spelling', value: 100, prompt: 'elf', answer: 'E-L-F', definition: 'd', sentence: 's' }
    const sled: SledQuestion = { id: 's', kind: 'sled', value: 400, title: 'Sled Run', runs: [] }
    expect(scoreSubmissions(q, { a: 'anything' })).toEqual({})
    expect(scoreSubmissions(word, { a: 'elf' })).toEqual({})
    expect(scoreSubmissions(sled, { a: 'anything' })).toEqual({})
  })

  it('skips blank submissions', () => {
    const fermi: FermiQuestion = { id: 'f', kind: 'fermi', value: 100, prompt: 'p', answer: 'a', numericAnswer: 10 }
    expect(scoreSubmissions(fermi, { a: '   ' })).toEqual({})
  })
})
