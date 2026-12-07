import { describe, expect, it } from 'vitest'
import { BOARD } from '../data/board'
import { createInitialState } from './reducer'
import { boardSchema } from './schema'
import { gameReducer } from './reducer'
import { answerOrder, bonusQuestions, findQuestion, mainBoard, isBoardCleared, leaders, liveQuestionId, pickerId, remainingQuestions, standings, tileWinners, totalQuestions } from './selectors'
import type { Team } from './types'

const team = (id: string, score: number): Team => ({ id, name: id, score })

describe('board data', () => {
  it('is valid', () => {
    expect(boardSchema.safeParse(BOARD).success).toBe(true)
  })

  it('is a 4 by 4 grid with ascending values in every column', () => {
    expect(BOARD.categories).toHaveLength(4)
    for (const category of BOARD.categories) {
      const values = category.questions.map((q) => q.value)
      expect(values).toHaveLength(4)
      expect(values).toEqual([...values].sort((a, b) => a - b))
    }
  })

  it('schema rejects duplicate question ids', () => {
    const dupe = { categories: [BOARD.categories[0], { ...BOARD.categories[0], id: 'copy' }] }
    expect(boardSchema.safeParse(dupe).success).toBe(false)
  })
})

describe('findQuestion', () => {
  it('locates a question and its category', () => {
    const found = findQuestion(BOARD, 'fermi-300')
    expect(found?.category.id).toBe('fermi')
    expect(found?.question.value).toBe(300)
  })

  it('returns null for missing or empty ids', () => {
    expect(findQuestion(BOARD, 'nope')).toBeNull()
    expect(findQuestion(BOARD, null)).toBeNull()
  })
})

describe('board progress', () => {
  it('counts questions and knows when the board is cleared', () => {
    const all = BOARD.categories.flatMap((c) => c.questions.map((q) => q.id))
    expect(totalQuestions(BOARD)).toBe(16)
    expect(isBoardCleared(createInitialState(), BOARD)).toBe(false)
    expect(isBoardCleared({ ...createInitialState(), usedQuestionIds: all }, BOARD)).toBe(true)
  })

  it('ignores saved ids that are no longer on the board', () => {
    const stale = { ...createInitialState(), usedQuestionIds: ['old-question', 'trivia-200'] }
    expect(remainingQuestions(stale, BOARD)).toBe(15)
  })
})

describe('bonus rounds', () => {
  // A board can keep a row off the board as bonus rounds for the host.
  const WITH_BONUS = { ...BOARD, bonusValues: [100] }

  it('plays the full 4 by 4 board by default', () => {
    expect(BOARD.categories.map((c) => c.questions.map((q) => q.value))).toEqual(Array.from({ length: 4 }, () => [100, 200, 300, 400]))
    expect(remainingQuestions(createInitialState(), BOARD)).toBe(16)
  })

  it('takes a bonus row off the board: 3 rows of 4 left', () => {
    const main = mainBoard(WITH_BONUS)
    expect(main.categories.map((c) => c.questions.map((q) => q.value))).toEqual(Array.from({ length: 4 }, () => [200, 300, 400]))
    expect(remainingQuestions(createInitialState(), WITH_BONUS)).toBe(12)
  })

  it('lists the bonus row, one per category', () => {
    expect(bonusQuestions(WITH_BONUS).map((b) => [b.category.title, b.question.id])).toEqual([
      ['Trivia Crack', 'trivia-100'],
      ['Christmas Estimations', 'fermi-100'],
      ['Spelling Bee', 'spelling-100'],
      ['Tricky Games', 'tricky-100'],
    ])
  })

  it('clears the board without playing the bonus rounds', () => {
    const main = mainBoard(WITH_BONUS).categories.flatMap((c) => c.questions.map((q) => q.id))
    expect(isBoardCleared({ ...createInitialState(), usedQuestionIds: main }, WITH_BONUS)).toBe(true)
  })

  it('leaves a board without bonus values whole', () => {
    expect(mainBoard({ categories: BOARD.categories })).toEqual({ categories: BOARD.categories })
    expect(bonusQuestions({ categories: BOARD.categories })).toEqual([])
  })
})

describe('leaders and standings', () => {
  it('crowns nobody before anyone scores', () => {
    expect(leaders([team('a', 0), team('b', 0)])).toEqual([])
  })

  it('returns all tied leaders', () => {
    expect(leaders([team('a', 300), team('b', 300), team('c', 100)]).map((t) => t.id)).toEqual(['a', 'b'])
  })

  it('sorts without mutating', () => {
    const teams = [team('a', 100), team('b', 500)]
    expect(standings(teams).map((t) => t.id)).toEqual(['b', 'a'])
    expect(teams.map((t) => t.id)).toEqual(['a', 'b'])
  })
})

describe('tileWinners', () => {
  it('maps awarded questions to the winning team, ignoring other events', () => {
    const state = {
      ...createInitialState(),
      history: [
        { kind: 'award', teamId: 'team-1', delta: 100, questionId: 'q1' },
        { kind: 'penalty', teamId: 'team-2', delta: -200, questionId: 'q2' },
        { kind: 'adjust', teamId: 'team-3', delta: 100, questionId: null },
        { kind: 'award', teamId: 'team-2', delta: 290, questionId: 'q3', group: 'q3' },
        { kind: 'award', teamId: 'team-3', delta: 120, questionId: 'q3', group: 'q3' },
        { kind: 'award', teamId: 'team-3', delta: 10, questionId: 'q3' },
      ] as const,
    }
    expect(tileWinners(state)).toEqual({ q1: ['team-1'], q3: ['team-2', 'team-3'] })
  })
})

describe('liveQuestionId', () => {
  const open = (questionId: string) => gameReducer(createInitialState(), { type: 'OPEN_QUESTION', questionId })

  it('is the open question, or nothing', () => {
    expect(liveQuestionId(createInitialState(), BOARD)).toBeNull()
    expect(liveQuestionId(open('trivia-100'), BOARD)).toBe('trivia-100')
  })

  it('moves to a fresh id on each Sled Run run, then to the results', () => {
    const sled = gameReducer(open('tricky-100'), { type: 'SLED_START', questionId: 'tricky-100' })
    expect(liveQuestionId(sled, BOARD)).toBe('tricky-100#0')
    const runs = BOARD.categories.find((c) => c.id === 'tricky')?.questions.find((q) => q.id === 'tricky-100')
    const count = runs?.kind === 'sled' ? runs.runs.length : 0
    const finished = Array.from({ length: count }).reduce<typeof sled>((state, _, stage) => {
      const revealed = gameReducer(state, { type: 'SLED_REVEAL', questionId: 'tricky-100', stage, answers: {} })
      return gameReducer(revealed, { type: 'SLED_NEXT', questionId: 'tricky-100' })
    }, sled)
    expect(liveQuestionId(gameReducer(sled, { type: 'SLED_REVEAL', questionId: 'tricky-100', stage: 0, answers: {} }), BOARD)).toBe('tricky-100#0')
    expect(liveQuestionId(finished, BOARD)).toBe('tricky-100#results')
  })
})

describe('turns', () => {
  const started = () => gameReducer(createInitialState(), { type: 'START_GAME', teamNames: ['A', 'B', 'C'] })

  it('rotates the pick after each finished question, and back again on undo', () => {
    const first = started()
    expect(pickerId(first)).toBe('team-1')
    const opened = gameReducer(first, { type: 'OPEN_QUESTION', questionId: 'trivia-100' })
    expect(pickerId(opened)).toBe('team-1')
    const done = gameReducer(opened, { type: 'AWARD', teamId: 'team-3', questionId: 'trivia-100', value: 100 })
    expect(pickerId(done)).toBe('team-2')
    expect(pickerId(gameReducer(done, { type: 'UNDO' }))).toBe('team-1')
  })

  it('does not move the pick when a question is backed out of', () => {
    const opened = gameReducer(started(), { type: 'OPEN_QUESTION', questionId: 'trivia-100' })
    expect(pickerId(gameReducer(opened, { type: 'CANCEL_QUESTION' }))).toBe('team-1')
  })

  it('answers in turn order starting with the team that picked', () => {
    const state = gameReducer(started(), { type: 'SET_PICKER', teamId: 'team-2' })
    expect(pickerId(state)).toBe('team-2')
    expect(answerOrder(state)).toEqual(['team-2', 'team-3', 'team-1'])
  })

  it('lets the host hand the pick to any team mid-game', () => {
    const opened = gameReducer(started(), { type: 'OPEN_QUESTION', questionId: 'trivia-100' })
    const done = gameReducer(opened, { type: 'COMPLETE_QUESTION' })
    const moved = gameReducer(done, { type: 'SET_PICKER', teamId: 'team-1' })
    expect(pickerId(moved)).toBe('team-1')
    expect(gameReducer(moved, { type: 'SET_PICKER', teamId: 'ghost' })).toBe(moved)
  })
})
