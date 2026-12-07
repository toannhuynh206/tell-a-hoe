import { describe, expect, it } from 'vitest'
import { applyBonusStep, bonusStatus, EMPTY_BONUS, undoBonusStep } from './barsBonus'
import type { BarsBonusProgress, BarsQuestion } from './types'

const song = (title: string) => ({ title, artist: 'X', cue: '', lyrics: [] })
const bars: BarsQuestion = {
  id: 'bars',
  kind: 'bars',
  value: 300,
  title: 'Bar for Bar',
  levels: [{ points: 100, songs: [song('a'), song('b'), song('c')] }],
  bonus: {
    title: 'Double or Nothing',
    categories: [
      { name: 'Disney', songs: [song('d1'), song('d2')] },
      { name: 'Country', songs: [] },
      { name: 'Rap', songs: [song('r1')] },
    ],
  },
}
const TEAMS = ['team-1', 'team-2', 'team-3']
const status = (bonus: Partial<BarsBonusProgress>, totals: Record<string, number> = { 'team-1': 200, 'team-2': 100, 'team-3': 0 }, over = true) =>
  bonusStatus(bars, { ...EMPTY_BONUS, ...bonus }, totals, over, TEAMS)

describe('Bar for Bar bonus', () => {
  it('waits for the rounds, and is skipped with no bonus or no points', () => {
    expect(status({}, undefined, false).stage).toBe('off')
    expect(bonusStatus({ ...bars, bonus: undefined }, EMPTY_BONUS, { 'team-1': 100 }, true, TEAMS).stage).toBe('off')
    expect(status({}, { 'team-1': 0, 'team-2': 0, 'team-3': 0 }).stage).toBe('skipped')
  })

  it('offers the leader double or nothing; keeping ends it with the points unchanged', () => {
    expect(status({})).toMatchObject({ stage: 'offer', teamId: 'team-1', stake: 200, tied: ['team-1'] })
    expect(status({ gamble: false })).toMatchObject({ stage: 'done', gamble: false, totals: { 'team-1': 200 } })
  })

  it('lets the host break a tie for the lead', () => {
    const tie = { 'team-1': 100, 'team-2': 100, 'team-3': 0 }
    expect(status({}, tie)).toMatchObject({ stage: 'team', tied: ['team-1', 'team-2'], teamId: null })
    expect(status({ teamId: 'team-2' }, tie)).toMatchObject({ stage: 'offer', teamId: 'team-2' })
    // Someone not tied for the lead can't be picked.
    expect(status({ teamId: 'team-3' }, tie).stage).toBe('team')
  })

  it('goes category, wheel, sing; a hit doubles the stake and a miss loses it', () => {
    expect(status({ gamble: true })).toMatchObject({ stage: 'category', categories: ['Disney', 'Country', 'Rap'] })
    expect(status({ gamble: true, category: 0 })).toMatchObject({ stage: 'spin', categoryName: 'Disney', remaining: [0, 1] })
    expect(status({ gamble: true, category: 0, song: 1 })).toMatchObject({ stage: 'sing', song: { title: 'd2' } })
    expect(status({ gamble: true, category: 0, song: 1, result: true })).toMatchObject({
      stage: 'done',
      result: true,
      totals: { 'team-1': 400, 'team-2': 100 },
    })
    expect(status({ gamble: true, category: 0, song: 1, result: false }).totals['team-1']).toBe(0)
  })

  it('skips the wheel with one song, or none yet (the host plays their own pick)', () => {
    expect(status({ gamble: true, category: 2 })).toMatchObject({ stage: 'sing', song: { title: 'r1' } })
    expect(status({ gamble: true, category: 1 })).toMatchObject({ stage: 'sing', song: null, categoryName: 'Country' })
  })

  it('records each step once and undoes the latest first', () => {
    const steps = [
      { kind: 'gamble', gamble: true },
      { kind: 'category', category: 0 },
      { kind: 'song', song: 1 },
    ] as const
    const filled = steps.reduce(applyBonusStep, EMPTY_BONUS)
    expect(filled).toMatchObject({ gamble: true, category: 0, song: 1 })
    expect(applyBonusStep(filled, { kind: 'category', category: 2 }).category).toBe(0)
    expect(undoBonusStep(filled)).toMatchObject({ gamble: true, category: 0, song: null })
    expect(undoBonusStep(EMPTY_BONUS)).toBeNull()
  })
})
