import { describe, expect, it, vi } from 'vitest'
import { CLASSIC_BOARD as BOARD } from '../test/classicBoard'
import { createInitialState, gameReducer } from '../game/reducer'
import type { GameState } from '../game/types'
import { emptyRound, liveRoundReducer } from '../party/liveRound'
import { remoteViewSchema } from '../shared/protocol'
import { createCommandBus } from './commandBus'
import { buildRemoteView } from './remoteView'

const started = () => gameReducer(createInitialState(), { type: 'START_GAME', teamNames: ['A', 'B', 'C'] })
const open = (state: GameState, questionId: string) => gameReducer(state, { type: 'OPEN_QUESTION', questionId })

describe('command bus', () => {
  it('sends a command to the latest screen that handles it', () => {
    const bus = createCommandBus()
    const board = vi.fn()
    const question = vi.fn()
    bus.subscribe(() => ({ open: board, reveal: board }))
    const leave = bus.subscribe(() => ({ reveal: question }))

    expect(bus.dispatch({ type: 'reveal' })).toBe(true)
    expect(question).toHaveBeenCalledWith({ type: 'reveal' })
    expect(board).not.toHaveBeenCalled()

    bus.dispatch({ type: 'open', questionId: 'q1' })
    expect(board).toHaveBeenCalledWith({ type: 'open', questionId: 'q1' })

    leave()
    bus.dispatch({ type: 'reveal' })
    expect(board).toHaveBeenCalledTimes(2)
    expect(bus.dispatch({ type: 'undo' })).toBe(false)
  })
})

describe('buildRemoteView', () => {
  it('shows the board, scores, and whose pick it is', () => {
    const view = buildRemoteView(started(), BOARD, emptyRound(null), null)
    expect(view).toMatchObject({
      phase: 'playing',
      pickerId: 'team-1',
      soundOn: true,
      tvSoundBlocked: false,
      canUndo: false,
      question: null,
    })
    expect(view.board.map((c) => c.title)).toEqual(['General Trivia', 'Christmas Estimations', 'Spelling Bee', 'Tricky Games'])
    expect(view.board[0].tiles[0]).toEqual({ id: 'trivia-100', value: 100, used: false })
    expect(remoteViewSchema.safeParse(view).success).toBe(true)
  })

  it('flags when the TV browser is still blocking sound, unless sound is off anyway', () => {
    expect(buildRemoteView(started(), BOARD, emptyRound(null), null, false).tvSoundBlocked).toBe(true)
    const muted = gameReducer(started(), { type: 'UPDATE_SETTINGS', settings: { soundOn: false } })
    expect(buildRemoteView(muted, BOARD, emptyRound(null), null, false).tvSoundBlocked).toBe(false)
  })

  it('gives the host the answer, turn order, and timer for a regular question', () => {
    const state = open(started(), 'trivia-100')
    const round = liveRoundReducer(emptyRound('trivia-100'), { type: 'MISS', questionId: 'trivia-100', teamId: 'team-1' })
    const view = buildRemoteView(state, BOARD, round, { running: true, remaining: 21 })
    expect(view.question).toMatchObject({
      answer: 'Paris',
      answerOrder: ['team-1', 'team-2', 'team-3'],
      answering: 'team-2',
      missed: ['team-1'],
      timer: { running: true, remaining: 21 },
      autoAwards: [],
    })
  })

  it('shows the spelling word and clues unmasked, for the host only', () => {
    const view = buildRemoteView(open(started(), 'spelling-200'), BOARD, emptyRound('spelling-200'), null)
    expect(view.question?.prompt).toBe('capitalism')
    expect(view.question?.notes[1]).toBe('Sentence: Black Friday is capitalism wearing a Santa hat.')
  })

  it('shows every Fermi guess and offers the closest team’s points after the reveal', () => {
    const state = open(started(), 'fermi-100')
    const guessed = liveRoundReducer(emptyRound('fermi-100'), {
      type: 'PHONE_SUBMIT',
      questionId: 'fermi-100',
      teamId: 'team-2',
      text: '20m',
    })
    expect(buildRemoteView(state, BOARD, guessed, null).question).toMatchObject({
      submissions: { 'team-2': '20m' },
      answerOrder: [],
      autoAwards: [],
    })
    expect(buildRemoteView(state, BOARD, guessed, null).question?.notes[0]).toMatch(/^Napkin math: 3 games on Christmas Day/)
    const revealed = liveRoundReducer(guessed, { type: 'REVEAL', questionId: 'fermi-100' })
    expect(buildRemoteView(state, BOARD, revealed, null).question?.autoAwards).toEqual([{ teamId: 'team-2', value: 100 }])
  })

  it('gives the host the Sled Run answers to score, and final payout', () => {
    expect(buildRemoteView(open(started(), 'tricky-100'), BOARD, emptyRound(null), null).question?.sled?.intro).toBe(true)
    const state = gameReducer(open(started(), 'tricky-100'), { type: 'SLED_START', questionId: 'tricky-100' })
    const first = buildRemoteView(state, BOARD, emptyRound('tricky-100#0'), null).question
    expect(first).toMatchObject({
      kind: 'sled',
      revealed: false,
      sled: { run: 1, runs: 4, intro: false, finished: false, rateable: [], shown: [], nextToShow: null },
    })
    // No trail-map notes on the remote.
    expect(first?.notes).toEqual([])

    const revealed = gameReducer(state, {
      type: 'SLED_REVEAL',
      questionId: 'tricky-100',
      stage: 0,
      answers: { 'team-1': 'Blitzen', 'team-2': 'Frosty' },
    })
    expect(buildRemoteView(revealed, BOARD, emptyRound(null), null).question).toMatchObject({
      revealed: true,
      submissions: { 'team-1': 'Blitzen', 'team-2': 'Frosty' },
      sled: { rateable: [], nextToShow: 'team-1' },
    })
    const bothShown = ['team-1', 'team-2'].reduce(
      (s, teamId) => gameReducer(s, { type: 'SLED_SHOW', questionId: 'tricky-100', teamId }),
      revealed,
    )
    expect(buildRemoteView(bothShown, BOARD, emptyRound(null), null).question?.sled).toMatchObject({
      rateable: [{ teamId: 'team-2', typed: 'Frosty', tier: null }],
      shown: ['team-1', 'team-2'],
      nextToShow: 'team-3',
    })

    const finished = [1, 2, 3].reduce(
      (s, stage) => {
        const shown = gameReducer(s, { type: 'SLED_REVEAL', questionId: 'tricky-100', stage, answers: {} })
        return gameReducer(shown, { type: 'SLED_NEXT', questionId: 'tricky-100' })
      },
      gameReducer(revealed, { type: 'SLED_NEXT', questionId: 'tricky-100' }),
    )
    expect(buildRemoteView(finished, BOARD, emptyRound(null), null).question).toMatchObject({
      prompt: 'Final standings',
      autoAwards: [{ teamId: 'team-1', value: 100 }],
      sled: { finished: true },
    })
  })
})
