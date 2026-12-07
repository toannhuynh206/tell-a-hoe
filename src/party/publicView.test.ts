import { describe, expect, it } from 'vitest'
import { CLASSIC_BOARD as BOARD } from '../test/classicBoard'
import { createInitialState, gameReducer } from '../game/reducer'
import type { GameState } from '../game/types'
import { publicViewSchema } from '../shared/protocol'
import { emptyRound, liveRoundReducer } from './liveRound'
import { maskWord } from '../game/mask'
import { buildPublicView } from './publicView'

const playing = (questionId: string | null): GameState => {
  const started = gameReducer(createInitialState(), { type: 'START_GAME', teamNames: ['A', 'B', 'C'] })
  return questionId ? gameReducer(started, { type: 'OPEN_QUESTION', questionId }) : started
}

describe('buildPublicView', () => {
  it('shares teams and phase, with no question on the board view', () => {
    const view = buildPublicView(playing(null), BOARD, emptyRound(null))
    expect(view).toEqual({
      phase: 'playing',
      teams: [
        { id: 'team-1', name: 'A', score: 0 },
        { id: 'team-2', name: 'B', score: 0 },
        { id: 'team-3', name: 'C', score: 0 },
      ],
      pickerId: 'team-1',
      question: null,
    })
    expect(publicViewSchema.safeParse(view).success).toBe(true)
  })

  it('has teams answer standard questions out loud in turn, and hides the answer until revealed', () => {
    const round = liveRoundReducer(emptyRound('trivia-100'), { type: 'MISS', questionId: 'trivia-100', teamId: 'team-1' })
    const view = buildPublicView(playing('trivia-100'), BOARD, round)
    expect(view.pickerId).toBe('team-1')
    expect(view.question).toMatchObject({
      inputMode: 'none',
      answer: null,
      verdicts: null,
      answerOrder: ['team-1', 'team-2', 'team-3'],
      answering: 'team-2',
      missed: ['team-1'],
    })
    expect(view.question?.prompt).toMatch(/McCallisters/)

    const revealed = buildPublicView(playing('trivia-100'), BOARD, { ...round, revealed: true })
    expect(revealed.question?.answer).toBe('Paris')
  })

  it('never sends the spelling word before the reveal, but shares the clues', () => {
    const view = buildPublicView(playing('spelling-200'), BOARD, emptyRound('spelling-200'))
    expect(view.question).toMatchObject({ inputMode: 'none', prompt: null, answer: null })
    expect(view.question?.clues).toHaveLength(2)
    expect(JSON.stringify(view)).not.toMatch(/mistletoe/i)
  })

  it('shows who has answered but not what, until the reveal', () => {
    const round = liveRoundReducer(emptyRound('fermi-100'), {
      type: 'PHONE_SUBMIT',
      questionId: 'fermi-100',
      teamId: 'team-1',
      text: '137',
    })
    const hidden = buildPublicView(playing('fermi-100'), BOARD, round)
    expect(hidden.question).toMatchObject({ inputMode: 'number', submitted: ['team-1'], verdicts: null, unit: 'points' })
    expect(JSON.stringify(hidden)).not.toContain('137')

    expect(hidden.question?.explanation).toEqual([])
    // Phones just get the question and a number box, no hint text.
    expect(hidden.question?.clues).toEqual([])

    const shown = buildPublicView(playing('fermi-100'), BOARD, { ...round, revealed: true })
    expect(shown.question?.verdicts?.['team-1']).toMatchObject({ correct: true, points: 100 })
    expect(shown.question?.explanation[0]).toMatch(/3 games on Christmas Day/)
  })

  it('ignores a live round that belongs to another question', () => {
    const stale = liveRoundReducer(emptyRound('trivia-100'), { type: 'REVEAL', questionId: 'trivia-100' })
    const view = buildPublicView(playing('trivia-200'), BOARD, stale)
    expect(view.question).toMatchObject({ id: 'trivia-200', revealed: false })
  })
})

describe('maskWord', () => {
  it('blanks every occurrence regardless of case', () => {
    expect(maskWord('Mistletoe? He loves mistletoe.', 'mistletoe')).toBe('_____? He loves _____.')
  })

  it('treats regex characters in the word literally', () => {
    expect(maskWord('a+b and aab', 'a+b')).toBe('_____ and aab')
  })
})

describe('buildPublicView for a Sled Run', () => {
  const sledState = () => gameReducer(playing('tricky-100'), { type: 'SLED_START', questionId: 'tricky-100' })
  const reveal = (state: GameState, stage: number, answers: Record<string, string>) =>
    gameReducer(state, { type: 'SLED_REVEAL', questionId: 'tricky-100', stage, answers })

  it('shows only the title on the intro, with no question and nothing to type', () => {
    const view = buildPublicView(playing('tricky-100'), BOARD, emptyRound(null))
    expect(view.question).toMatchObject({ prompt: 'Sled Race', inputMode: 'none', clues: [], sled: { intro: true } })
    expect(JSON.stringify(view)).not.toContain('reindeer')
  })

  it('sends the current run with a per-run id and no answers before the reveal', () => {
    const round = liveRoundReducer(emptyRound('tricky-100#0'), {
      type: 'PHONE_SUBMIT',
      questionId: 'tricky-100#0',
      teamId: 'team-1',
      text: 'Blitzen',
    })
    const view = buildPublicView(sledState(), BOARD, round)
    expect(view.question).toMatchObject({
      id: 'tricky-100#0',
      kind: 'sled',
      inputMode: 'text',
      revealed: false,
      answer: null,
      verdicts: null,
      submitted: ['team-1'],
      sled: { run: 1, runs: 4, intro: false, mountain: 'the Matterhorn', points: { 'team-1': 0, 'team-2': 0, 'team-3': 0 }, finished: false },
    })
    expect(view.question?.prompt).toMatch(/reindeer/)
    expect(JSON.stringify(view)).not.toContain('Blitzen')
    expect(publicViewSchema.safeParse(view).success).toBe(true)
  })

  it('after time is up, shares only the answers the host has revealed', () => {
    const closed = reveal(sledState(), 0, { 'team-1': 'Blitzen', 'team-2': 'Rudolph', 'team-3': 'Frosty' })
    const hidden = buildPublicView(closed, BOARD, emptyRound(null))
    expect(hidden.question).toMatchObject({ revealed: true, answer: null, verdicts: {}, sled: { points: { 'team-1': 0 } } })
    expect(JSON.stringify(hidden)).not.toContain('Blitzen')

    const show = (state: GameState, teamId: string) => gameReducer(state, { type: 'SLED_SHOW', questionId: 'tricky-100', teamId })
    const one = buildPublicView(show(closed, 'team-1'), BOARD, emptyRound(null))
    expect(one.question?.verdicts?.['team-1'].detail).toBe('Double Black! 100 pts')
    expect(one.question?.verdicts?.['team-2']).toBeUndefined()
    expect(one.question?.sled?.points).toEqual({ 'team-1': 100, 'team-2': 0, 'team-3': 0 })

    const all = buildPublicView(show(show(show(closed, 'team-1'), 'team-2'), 'team-3'), BOARD, emptyRound(null))
    // The rarest answers stay on the TV; phones only get their own result and points.
    expect(all.question).toMatchObject({ answer: null, clues: [] })
    expect(all.question?.verdicts?.['team-3']).toMatchObject({ correct: false, detail: 'Wipeout! Not on the trail map' })
  })

  it('shows the next run fresh, and final points once every run is done', () => {
    const afterFirst = gameReducer(reveal(sledState(), 0, { 'team-1': 'Blitzen' }), {
      type: 'SLED_NEXT',
      questionId: 'tricky-100',
    })
    expect(buildPublicView(afterFirst, BOARD, emptyRound(null)).question).toMatchObject({
      id: 'tricky-100#1',
      revealed: false,
      verdicts: null,
      sled: { run: 2, mountain: 'Mont Blanc', points: { 'team-1': 100 } },
    })

    const finished = [1, 2, 3].reduce(
      (state, stage) =>
        gameReducer(reveal(state, stage, { 'team-1': 'x' }), { type: 'SLED_NEXT', questionId: 'tricky-100' }),
      afterFirst,
    )
    const final = buildPublicView(finished, BOARD, emptyRound(null)).question
    expect(final).toMatchObject({ id: 'tricky-100#results', prompt: 'Final standings', revealed: true, answer: null })
    expect(final?.sled?.finished).toBe(true)
    expect(final?.verdicts?.['team-1']).toEqual({ correct: true, points: 100, detail: '100 race points' })
    expect(final?.verdicts?.['team-2']).toEqual({ correct: false, points: 0, detail: '0 race points' })

    // Only the furthest team is told it won, not every team.
    const closeRace = [1, 2, 3].reduce(
      (state, stage) =>
        gameReducer(reveal(state, stage, stage === 1 ? { 'team-2': 'Whistle Stop', 'team-3': 'Let It Go' } : {}), {
          type: 'SLED_NEXT',
          questionId: 'tricky-100',
        }),
      afterFirst,
    )
    const verdicts = buildPublicView(closeRace, BOARD, emptyRound(null)).question?.verdicts
    expect(verdicts?.['team-1']).toMatchObject({ correct: true, points: 100 })
    expect(verdicts?.['team-2']).toMatchObject({ correct: true, points: 100 })
    expect(verdicts?.['team-3']).toMatchObject({ correct: false, points: 0, detail: '10 race points' })
  })
})

describe('buildPublicView for an off-screen game', () => {
  it('sends phones just the title and rules, with nothing to type', () => {
    const view = buildPublicView(playing('tricky-400'), BOARD, emptyRound(null))
    expect(view.question).toMatchObject({ kind: 'event', prompt: 'Beerio Kart', inputMode: 'none', answering: null })
    expect(view.question?.clues).toContain('4 racers per team.')
    expect(publicViewSchema.safeParse(view).success).toBe(true)
  })
})
