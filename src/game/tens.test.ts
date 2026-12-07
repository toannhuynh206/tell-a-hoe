import { describe, expect, it } from 'vitest'
import { lastGuessResult, tensAccepts, tensStatus, wordBank } from './tens'
import type { TensProgress, TensQuestion } from './types'

const cocktails: TensQuestion = {
  id: 'tens',
  kind: 'tens',
  value: 200,
  title: 'Daily Tens',
  prompt: 'Most Popular Cocktails',
  answers: ['Margarita', 'Martini', ['Moscow Mule', 'Mule'], 'Espresso Martini'],
  decoys: ['Negroni', 'Mai Tai'],
  lives: 3,
}
const TEAMS = ['team-1', 'team-2', 'team-3']
const play = (...guesses: [string, string][]): TensProgress => ({
  started: true,
  ended: false,
  guesses: guesses.map(([teamId, text]) => ({ teamId, text })),
})
const team = (p: TensProgress, id: string) => tensStatus(cocktails, p, TEAMS).teams.find((t) => t.teamId === id)!

describe('Daily Tens', () => {
  it('fills in ranks for right answers, with aliases and typos, telling Martini from Espresso Martini', () => {
    const p = play(['team-1', 'espresso martini'], ['team-1', 'martni'], ['team-1', 'mule'])
    expect(team(p, 'team-1').found).toEqual([4, 2, 3])
    expect(team(p, 'team-1').livesLeft).toBe(3)
  })

  it('costs a life for a wrong guess, never twice for the same one, and nothing for a repeat', () => {
    const p = play(['team-2', 'Negroni'], ['team-2', 'negroni'], ['team-2', 'Margarita'], ['team-2', 'margarita'])
    expect(team(p, 'team-2')).toMatchObject({ livesLeft: 2, misses: ['Negroni'], found: [1] })
  })

  it('knocks a team out after its last life and ignores its later guesses', () => {
    const p = play(['team-3', 'a'], ['team-3', 'bb'], ['team-3', 'ccc'], ['team-3', 'Margarita'])
    expect(team(p, 'team-3')).toMatchObject({ out: true, livesLeft: 0, found: [] })
    expect(tensAccepts(cocktails, p, TEAMS, 'team-3')).toBe(false)
    expect(tensAccepts(cocktails, p, TEAMS, 'team-1')).toBe(true)
  })

  it('ends the round when the first team finds them all, and that team wins', () => {
    const p = play(
      ['team-1', 'Margarita'],
      ['team-2', 'Margarita'],
      ['team-2', 'Martini'],
      ['team-2', 'Mule'],
      ['team-2', 'Espresso Martini'],
      ['team-1', 'Martini'],
    )
    const status = tensStatus(cocktails, p, TEAMS)
    expect(status).toMatchObject({ over: true, winners: ['team-2'] })
    expect(team(p, 'team-1').found).toEqual([1])
  })

  it('gives it to the most found when everyone is out or the host ends it', () => {
    const out = play(['team-1', 'Margarita'], ...(['x1', 'x2', 'x3'].flatMap((x) => TEAMS.map((t) => [t, x] as [string, string]))))
    expect(tensStatus(cocktails, out, TEAMS)).toMatchObject({ over: true, winners: ['team-1'] })
    const ended = { ...play(['team-1', 'Mule'], ['team-3', 'Martini']), ended: true }
    expect(tensStatus(cocktails, ended, TEAMS)).toMatchObject({ over: true, winners: ['team-1', 'team-3'] })
    expect(tensStatus(cocktails, { ...play(), ended: true }, TEAMS).winners).toEqual([])
  })

  it('is not open before the host starts it', () => {
    expect(tensAccepts(cocktails, { ...play(), started: false }, TEAMS, 'team-1')).toBe(false)
    expect(tensStatus(cocktails, { ...play(), started: false }, TEAMS).over).toBe(false)
  })

  it('reports how the latest guess came out', () => {
    expect(lastGuessResult(cocktails, play(['team-1', 'Mule']), TEAMS)).toEqual({ kind: 'found', rank: 3, text: 'Moscow Mule' })
    expect(lastGuessResult(cocktails, play(['team-1', 'Mai Tai']), TEAMS)).toEqual({ kind: 'miss' })
    expect(lastGuessResult(cocktails, play(), TEAMS)).toEqual({ kind: 'ignored' })
  })

  it('builds an alphabetical word bank of every answer plus the decoys', () => {
    expect(wordBank(cocktails)).toEqual(['Espresso Martini', 'Mai Tai', 'Margarita', 'Martini', 'Moscow Mule', 'Negroni'])
  })
})
