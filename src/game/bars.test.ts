import { describe, expect, it } from 'vitest'
import { barsAwards, barsStatus, barsTurns, wheelOptions } from './bars'
import { EMPTY_BONUS } from './barsBonus'
import type { BarsProgress, BarsQuestion } from './types'

const song = (title: string) => ({ title, artist: 'Trad.', cue: '', lyrics: ['line'] })
const bars: BarsQuestion = {
  id: 'bars',
  kind: 'bars',
  value: 300,
  title: 'Bar for Bar',
  levels: [
    { name: 'Christmas Songs', points: 50, songs: [song('a1'), song('a2'), song('a3')] },
    { name: 'Throwbacks', points: 100, songs: [song('b1'), song('b2'), song('b3')] },
    { points: 150, songs: [song('c1'), song('c2'), song('c3')] },
  ],
}
const TEAMS = ['team-1', 'team-2', 'team-3']
const played = (results: boolean[], picks: (number | null)[] = []): BarsProgress => ({
  started: true,
  lyricsShown: false,
  results,
  picks,
  bonus: EMPTY_BONUS,
})

describe('Bar for Bar', () => {
  it('goes level by level, team by team', () => {
    expect(barsTurns(bars, TEAMS).map((t) => [t.teamId, t.points])).toEqual([
      ['team-1', 50], ['team-2', 50], ['team-3', 50],
      ['team-1', 100], ['team-2', 100], ['team-3', 100],
      ['team-1', 150], ['team-2', 150], ['team-3', 150],
    ])
  })

  it('waits for the wheel, then plays the picked song; the last rep gets what is left', () => {
    const first = barsStatus(bars, played([]), TEAMS).current
    expect(first).toMatchObject({ teamId: 'team-1', levelName: 'Christmas Songs', song: null, needsSpin: true, remaining: [0, 1, 2] })

    expect(barsStatus(bars, played([], [2]), TEAMS).current).toMatchObject({ song: { title: 'a3' }, needsSpin: false })
    // Team 2 spins from the two songs left.
    expect(barsStatus(bars, played([true], [2]), TEAMS).current).toMatchObject({ teamId: 'team-2', needsSpin: true, remaining: [0, 1] })
    expect(wheelOptions(bars, played([true], [2]), TEAMS, 1)).toEqual([0, 1])
    // Team 3 doesn't spin: one song left.
    expect(barsStatus(bars, played([true, false], [2, 0]), TEAMS).current).toMatchObject({
      teamId: 'team-3',
      song: { title: 'a2' },
      needsSpin: false,
      remaining: [1],
    })
    // A new level brings a fresh pool, with its own name (or "Level 3").
    expect(barsStatus(bars, played([true, false, true], [2, 0]), TEAMS).current).toMatchObject({
      levelName: 'Throwbacks',
      needsSpin: true,
      remaining: [0, 1, 2],
    })
    expect(barsStatus(bars, played([true, true, true, true, true, true], [0, 1, null, 0, 1]), TEAMS).current?.levelName).toBe('Level 3')
  })

  it('ignores a pick for a song already used in the level', () => {
    expect(barsStatus(bars, played([true], [2, 2]), TEAMS).current).toMatchObject({ needsSpin: true, remaining: [0, 1] })
  })

  it('adds up points, a miss scores nothing, and play goes on', () => {
    const s = barsStatus(bars, played([true, false, true, true], [0, 1, null, 2]), TEAMS)
    expect(s.totals).toEqual({ 'team-1': 150, 'team-2': 0, 'team-3': 50 })
    expect(s.grid['team-2']).toEqual([false, null, null])
    expect(s.current).toMatchObject({ teamId: 'team-2', level: 1, points: 100 })
  })

  it('finishes after the last turn; a perfect run is worth 300', () => {
    const s = barsStatus(bars, played([true, false, false, true, false, false, true, false, false]), TEAMS)
    expect(s).toMatchObject({ finished: true, current: null })
    expect(s.totals['team-1']).toBe(300)
    expect(barsAwards(bars, played([true, false, true]), TEAMS)).toEqual([
      { teamId: 'team-1', value: 50 },
      { teamId: 'team-3', value: 50 },
    ])
  })

  it('only gives as many turns in a level as it has songs', () => {
    const short = { ...bars, levels: [{ points: 50, songs: [song('only')] }] }
    expect(barsTurns(short, TEAMS).map((t) => t.teamId)).toEqual(['team-1'])
    expect(barsStatus(short, played([]), TEAMS).current).toMatchObject({ song: { title: 'only' }, needsSpin: false })
  })
})
