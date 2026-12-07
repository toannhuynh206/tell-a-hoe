import { describe, expect, it } from 'vitest'
import { checkRaceAnswer, raceProblem, raceWinners } from './mathRace'

describe('raceProblem', () => {
  it('gives every phone the same sums in the same order for a tile, and different ones for another tile', () => {
    const first = Array.from({ length: 30 }, (_, i) => raceProblem('trivia-400', i))
    expect(Array.from({ length: 30 }, (_, i) => raceProblem('trivia-400', i))).toEqual(first)
    expect(Array.from({ length: 30 }, (_, i) => raceProblem('trivia-300', i))).not.toEqual(first)
  })

  it('mixes all four operations, with whole, non-negative answers that are quick to work out', () => {
    const problems = Array.from({ length: 400 }, (_, i) => raceProblem('trivia-400', i))
    const ops = new Set(problems.map((p) => p.text.match(/[+−×÷]/)?.[0]))
    expect(ops).toEqual(new Set(['+', '−', '×', '÷']))
    for (const p of problems) {
      expect(Number.isInteger(p.answer)).toBe(true)
      expect(p.answer).toBeGreaterThanOrEqual(0)
      expect(p.answer).toBeLessThanOrEqual(144)
      const [a, op, b] = p.text.split(' ')
      const x = Number(a)
      const y = Number(b)
      const expected = op === '+' ? x + y : op === '−' ? x - y : op === '×' ? x * y : x / y
      expect(expected).toBe(p.answer)
    }
  })

  it('never repeats the same sum twice in a row', () => {
    const texts = Array.from({ length: 200 }, (_, i) => raceProblem('trivia-400', i).text)
    expect(texts.every((t, i) => i === 0 || t !== texts[i - 1])).toBe(true)
  })
})

describe('checkRaceAnswer', () => {
  it('accepts the right number for that sum, with spaces or a leading zero', () => {
    const p = raceProblem('trivia-400', 3)
    expect(checkRaceAnswer('trivia-400', 3, String(p.answer))).toBe(true)
    expect(checkRaceAnswer('trivia-400', 3, ` 0${p.answer} `)).toBe(true)
    expect(checkRaceAnswer('trivia-400', 3, String(p.answer + 1))).toBe(false)
    expect(checkRaceAnswer('trivia-400', 3, 'abc')).toBe(false)
    expect(checkRaceAnswer('trivia-400', 3, '')).toBe(false)
  })
})

describe('raceWinners', () => {
  it('is whoever solved the most, all of them on a tie, and nobody if nobody solved any', () => {
    expect(raceWinners({ 'team-1': 12, 'team-2': 15, 'team-3': 9 })).toEqual(['team-2'])
    expect(raceWinners({ 'team-1': 15, 'team-2': 15, 'team-3': 9 })).toEqual(['team-1', 'team-2'])
    expect(raceWinners({ 'team-1': 0, 'team-2': 0 })).toEqual([])
    expect(raceWinners({})).toEqual([])
  })
})
