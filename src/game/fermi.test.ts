import { describe, expect, it } from 'vitest'
import { describeMiss, findClosestTeams, orderOfMagnitudeError, parseGuess } from './fermi'

describe('parseGuess', () => {
  it.each([
    ['1000', 1000],
    ['1,000,000', 1_000_000],
    [' 2.5 ', 2.5],
    ['3k', 3000],
    ['4.2m', 4_200_000],
    ['1b', 1_000_000_000],
    ['1e6', 1_000_000],
  ])('parses %s', (input, expected) => {
    expect(parseGuess(input)).toBe(expected)
  })

  it.each(['', '   ', 'lots', '-', '12abc'])('rejects %j', (input) => {
    expect(parseGuess(input)).toBeNull()
  })
})

describe('orderOfMagnitudeError', () => {
  it('is zero for an exact guess', () => {
    expect(orderOfMagnitudeError(500, 500)).toBe(0)
  })

  it('treats 10x too high and 10x too low as equally wrong', () => {
    expect(orderOfMagnitudeError(1000, 100)).toBeCloseTo(1)
    expect(orderOfMagnitudeError(10, 100)).toBeCloseTo(1)
  })

  it('falls back to absolute distance when values are not positive', () => {
    expect(orderOfMagnitudeError(-5, 0)).toBe(5)
  })
})

describe('findClosestTeams', () => {
  it('picks the team closest by order of magnitude', () => {
    expect(findClosestTeams({ a: 50, b: 2000, c: 900 }, 1000)).toEqual(['c'])
  })

  it('returns every team tied for closest', () => {
    expect(findClosestTeams({ a: 10, b: 1000, c: 5 }, 100)).toEqual(['a', 'b'])
  })

  it('skips missing guesses and returns nothing when no one guessed', () => {
    expect(findClosestTeams({ a: null, b: 80 }, 100)).toEqual(['b'])
    expect(findClosestTeams({ a: null }, 100)).toEqual([])
  })
})

describe('describeMiss', () => {
  it('describes exact, low, high, and nonsense guesses', () => {
    expect(describeMiss(100, 100)).toBe('Exact!')
    expect(describeMiss(50, 100)).toBe('2.0× too low')
    expect(describeMiss(100_000, 100)).toBe('1,000× too high')
    expect(describeMiss(0, 100)).toBe('Not a real estimate')
  })
})
