import { describe, expect, it } from 'vitest'
import { currentAnswerer, emptyRound, liveRoundReducer, roundFor } from './liveRound'

const q = 'q1'
const play = (...actions: Parameters<typeof liveRoundReducer>[1][]) => actions.reduce(liveRoundReducer, emptyRound(q))
const ORDER = ['team-2', 'team-3', 'team-1']

describe('liveRound', () => {
  it('passes the question along the turn order as teams miss', () => {
    expect(currentAnswerer(ORDER, play().missed)).toBe('team-2')
    const round = play(
      { type: 'MISS', questionId: q, teamId: 'team-2' },
      { type: 'MISS', questionId: q, teamId: 'team-2' },
    )
    expect(round.missed).toEqual(['team-2'])
    expect(currentAnswerer(ORDER, round.missed)).toBe('team-3')
    const allMissed = play(...ORDER.map((teamId) => ({ type: 'MISS' as const, questionId: q, teamId })))
    expect(currentAnswerer(ORDER, allMissed.missed)).toBeNull()
  })

  it('locks in the first phone answer', () => {
    const round = play(
      { type: 'PHONE_SUBMIT', questionId: q, teamId: 'team-1', text: '25m' },
      { type: 'PHONE_SUBMIT', questionId: q, teamId: 'team-1', text: '30m' },
    )
    expect(round.submissions).toEqual({ 'team-1': '25m' })
    expect(round.locked).toEqual(['team-1'])
  })

  it('lets the host type for a team without locking it', () => {
    const round = play({ type: 'HOST_SET', questionId: q, teamId: 'team-3', text: '5k' })
    expect(round.submissions).toEqual({ 'team-3': '5k' })
    expect(round.locked).toEqual([])
  })

  it('ignores phone answers after the reveal', () => {
    const round = play({ type: 'REVEAL', questionId: q }, { type: 'PHONE_SUBMIT', questionId: q, teamId: 'team-1', text: 'late' })
    expect(round.revealed).toBe(true)
    expect(round.submissions).toEqual({})
  })

  it('starts fresh when an action is for a different question', () => {
    const round = play({ type: 'MISS', questionId: q, teamId: 'team-1' }, { type: 'REVEAL', questionId: q })
    const next = liveRoundReducer(round, { type: 'MISS', questionId: 'q2', teamId: 'team-3' })
    expect(next).toEqual({ ...emptyRound('q2'), missed: ['team-3'] })
  })

  it('roundFor returns an empty round when the stored one is stale', () => {
    const round = play({ type: 'MISS', questionId: q, teamId: 'team-1' })
    expect(roundFor(round, q)).toBe(round)
    expect(roundFor(round, 'other')).toEqual(emptyRound('other'))
  })
})
