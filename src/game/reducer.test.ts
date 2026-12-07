import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, DEFAULT_TEAM_NAMES, MAX_TEAM_NAME_LENGTH } from './constants'
import { createInitialState, gameReducer } from './reducer'
import { raceProblem } from './mathRace'
import type { GameState } from './types'

const started = (): GameState =>
  gameReducer(createInitialState(), { type: 'START_GAME', teamNames: ['Elves', 'Reindeer', 'Grinches'] })

const scoreOf = (state: GameState, teamId: string) => state.teams.find((t) => t.id === teamId)?.score

describe('createInitialState', () => {
  it('starts in setup with three zero-score default teams', () => {
    const state = createInitialState()
    expect(state.phase).toBe('setup')
    expect(state.teams.map((t) => t.name)).toEqual([...DEFAULT_TEAM_NAMES])
    expect(state.teams.every((t) => t.score === 0)).toBe(true)
    expect(state.settings).toEqual(DEFAULT_SETTINGS)
  })
})

describe('START_GAME', () => {
  it('names the teams and moves to playing', () => {
    const state = started()
    expect(state.phase).toBe('playing')
    expect(state.teams.map((t) => t.name)).toEqual(['Elves', 'Reindeer', 'Grinches'])
  })

  it('falls back to default names for blank entries and trims/clamps long ones', () => {
    const long = 'x'.repeat(MAX_TEAM_NAME_LENGTH + 10)
    const state = gameReducer(createInitialState(), { type: 'START_GAME', teamNames: ['  ', ` ${long} `] })
    expect(state.teams[0].name).toBe(DEFAULT_TEAM_NAMES[0])
    expect(state.teams[1].name).toHaveLength(MAX_TEAM_NAME_LENGTH)
    expect(state.teams[2].name).toBe(DEFAULT_TEAM_NAMES[2])
  })

  it('does not mutate the previous state', () => {
    const before = createInitialState()
    const snapshot = structuredClone(before)
    gameReducer(before, { type: 'START_GAME', teamNames: ['A', 'B', 'C'] })
    expect(before).toEqual(snapshot)
  })
})

describe('questions', () => {
  it('opens and cancels a question without marking it used', () => {
    const opened = gameReducer(started(), { type: 'OPEN_QUESTION', questionId: 'q1' })
    expect(opened.activeQuestionId).toBe('q1')
    const cancelled = gameReducer(opened, { type: 'CANCEL_QUESTION' })
    expect(cancelled.activeQuestionId).toBeNull()
    expect(cancelled.usedQuestionIds).toEqual([])
  })

  it('ignores opening a question that is already used', () => {
    const done = gameReducer(gameReducer(started(), { type: 'OPEN_QUESTION', questionId: 'q1' }), {
      type: 'COMPLETE_QUESTION',
    })
    expect(gameReducer(done, { type: 'OPEN_QUESTION', questionId: 'q1' })).toBe(done)
  })

  it('completing with no winner marks the question used and closes it', () => {
    const opened = gameReducer(started(), { type: 'OPEN_QUESTION', questionId: 'q1' })
    const done = gameReducer(opened, { type: 'COMPLETE_QUESTION' })
    expect(done.activeQuestionId).toBeNull()
    expect(done.usedQuestionIds).toEqual(['q1'])
    expect(done.history).toEqual([{ kind: 'nobody', teamId: '', delta: 0, questionId: 'q1' }])
  })

  it('can undo "nobody got it" to put the present back', () => {
    const opened = gameReducer(started(), { type: 'OPEN_QUESTION', questionId: 'q1' })
    const undone = gameReducer(gameReducer(opened, { type: 'COMPLETE_QUESTION' }), { type: 'UNDO' })
    expect(undone.usedQuestionIds).toEqual([])
    expect(undone.history).toEqual([])
    expect(undone.teams.every((t) => t.score === 0)).toBe(true)
  })

  it('completing when nothing is open is a no-op', () => {
    const state = started()
    expect(gameReducer(state, { type: 'COMPLETE_QUESTION' })).toBe(state)
  })
})

describe('AWARD', () => {
  it('adds points, records history, closes and uses the question', () => {
    const opened = gameReducer(started(), { type: 'OPEN_QUESTION', questionId: 'q1' })
    const teamId = opened.teams[1].id
    const next = gameReducer(opened, { type: 'AWARD', teamId, questionId: 'q1', value: 300 })
    expect(scoreOf(next, teamId)).toBe(300)
    expect(next.activeQuestionId).toBeNull()
    expect(next.usedQuestionIds).toEqual(['q1'])
    expect(next.history).toEqual([{ kind: 'award', teamId, delta: 300, questionId: 'q1' }])
  })

  it('ignores unknown teams', () => {
    const state = started()
    expect(gameReducer(state, { type: 'AWARD', teamId: 'nope', questionId: 'q1', value: 100 })).toBe(state)
  })
})

describe('PENALIZE', () => {
  it('does nothing when wrong answers are free', () => {
    const state = started()
    const teamId = state.teams[0].id
    expect(gameReducer(state, { type: 'PENALIZE', teamId, questionId: 'q1', value: 200 })).toBe(state)
  })

  it('subtracts points and keeps the question open when penalties are on', () => {
    const withPenalty = gameReducer(started(), { type: 'UPDATE_SETTINGS', settings: { wrongAnswersLosePoints: true } })
    const opened = gameReducer(withPenalty, { type: 'OPEN_QUESTION', questionId: 'q1' })
    const teamId = opened.teams[0].id
    const next = gameReducer(opened, { type: 'PENALIZE', teamId, questionId: 'q1', value: 200 })
    expect(scoreOf(next, teamId)).toBe(-200)
    expect(next.activeQuestionId).toBe('q1')
    expect(next.history.at(-1)).toEqual({ kind: 'penalty', teamId, delta: -200, questionId: 'q1' })
  })
})

describe('ADJUST_SCORE', () => {
  it('applies a manual correction', () => {
    const state = started()
    const teamId = state.teams[2].id
    const next = gameReducer(state, { type: 'ADJUST_SCORE', teamId, delta: -100 })
    expect(scoreOf(next, teamId)).toBe(-100)
    expect(next.history.at(-1)).toEqual({ kind: 'adjust', teamId, delta: -100, questionId: null })
  })

  it('ignores zero deltas', () => {
    const state = started()
    expect(gameReducer(state, { type: 'ADJUST_SCORE', teamId: state.teams[0].id, delta: 0 })).toBe(state)
  })
})

describe('UNDO', () => {
  it('is a no-op with empty history', () => {
    const state = started()
    expect(gameReducer(state, { type: 'UNDO' })).toBe(state)
  })

  it('reverts an award and puts the tile back on the board', () => {
    const opened = gameReducer(started(), { type: 'OPEN_QUESTION', questionId: 'q1' })
    const teamId = opened.teams[0].id
    const awarded = gameReducer(opened, { type: 'AWARD', teamId, questionId: 'q1', value: 400 })
    const undone = gameReducer(awarded, { type: 'UNDO' })
    expect(scoreOf(undone, teamId)).toBe(0)
    expect(undone.usedQuestionIds).toEqual([])
    expect(undone.history).toEqual([])
  })

  it('reverts a penalty without touching the board', () => {
    const withPenalty = gameReducer(started(), { type: 'UPDATE_SETTINGS', settings: { wrongAnswersLosePoints: true } })
    const teamId = withPenalty.teams[0].id
    const penalized = gameReducer(withPenalty, { type: 'PENALIZE', teamId, questionId: 'q2', value: 100 })
    const undone = gameReducer(penalized, { type: 'UNDO' })
    expect(scoreOf(undone, teamId)).toBe(0)
    expect(undone.usedQuestionIds).toEqual([])
  })

  it('reopens a finished game when undoing the final award', () => {
    const opened = gameReducer(started(), { type: 'OPEN_QUESTION', questionId: 'q1' })
    const awarded = gameReducer(opened, { type: 'AWARD', teamId: opened.teams[0].id, questionId: 'q1', value: 100 })
    const ended = gameReducer(awarded, { type: 'END_GAME' })
    expect(gameReducer(ended, { type: 'UNDO' }).phase).toBe('playing')
  })
})

describe('teams and settings', () => {
  it('renames a team, ignoring blank names', () => {
    const state = started()
    const teamId = state.teams[0].id
    expect(gameReducer(state, { type: 'RENAME_TEAM', teamId, name: '  Jolly  ' }).teams[0].name).toBe('Jolly')
    expect(gameReducer(state, { type: 'RENAME_TEAM', teamId, name: '   ' })).toBe(state)
  })

  it('merges settings', () => {
    const next = gameReducer(started(), { type: 'UPDATE_SETTINGS', settings: { soundOn: false } })
    expect(next.settings).toEqual({ ...DEFAULT_SETTINGS, soundOn: false })
  })
})

describe('END_GAME and RESET', () => {
  it('ends the game and closes any open question', () => {
    const opened = gameReducer(started(), { type: 'OPEN_QUESTION', questionId: 'q1' })
    const ended = gameReducer(opened, { type: 'END_GAME' })
    expect(ended.phase).toBe('finished')
    expect(ended.activeQuestionId).toBeNull()
  })

  it('resumes a game that was ended early', () => {
    const ended = gameReducer(started(), { type: 'END_GAME' })
    expect(gameReducer(ended, { type: 'RESUME_GAME' }).phase).toBe('playing')
  })

  it('only resumes from the finished phase', () => {
    const setup = createInitialState()
    expect(gameReducer(setup, { type: 'RESUME_GAME' })).toBe(setup)
  })

  it('resets to setup but keeps team names and settings', () => {
    const tweaked = gameReducer(started(), { type: 'UPDATE_SETTINGS', settings: { timerSeconds: 60 } })
    const scored = gameReducer(tweaked, { type: 'ADJUST_SCORE', teamId: tweaked.teams[0].id, delta: 500 })
    const reset = gameReducer(scored, { type: 'RESET' })
    expect(reset.phase).toBe('setup')
    expect(reset.teams.map((t) => t.name)).toEqual(['Elves', 'Reindeer', 'Grinches'])
    expect(reset.teams.every((t) => t.score === 0)).toBe(true)
    expect(reset.settings.timerSeconds).toBe(60)
    expect(reset.history).toEqual([])
    expect(reset.usedQuestionIds).toEqual([])
  })
})

describe('AWARD_MANY', () => {
  it('scores several teams at once and retires the question', () => {
    const opened = gameReducer(started(), { type: 'OPEN_QUESTION', questionId: 'q9' })
    const [a, b, c] = opened.teams.map((t) => t.id)
    const next = gameReducer(opened, {
      type: 'AWARD_MANY',
      questionId: 'q9',
      awards: [
        { teamId: a, value: 290 },
        { teamId: b, value: 110 },
        { teamId: c, value: 0 },
        { teamId: 'ghost', value: 50 },
      ],
    })
    expect(next.teams.map((t) => t.score)).toEqual([290, 110, 0])
    expect(next.history).toHaveLength(2)
    expect(next.history.every((e) => e.group === 'q9')).toBe(true)
    expect(next.usedQuestionIds).toEqual(['q9'])
    expect(next.activeQuestionId).toBeNull()
  })

  it('with no positive awards just retires the question', () => {
    const opened = gameReducer(started(), { type: 'OPEN_QUESTION', questionId: 'q9' })
    const next = gameReducer(opened, { type: 'AWARD_MANY', questionId: 'q9', awards: [] })
    expect(next.history).toEqual([])
    expect(next.usedQuestionIds).toEqual(['q9'])
  })

  it('undoes a whole group in one step and reopens the tile', () => {
    const base = gameReducer(started(), { type: 'ADJUST_SCORE', teamId: 'team-3', delta: 100 })
    const opened = gameReducer(base, { type: 'OPEN_QUESTION', questionId: 'q9' })
    const awarded = gameReducer(opened, {
      type: 'AWARD_MANY',
      questionId: 'q9',
      awards: [
        { teamId: 'team-1', value: 200 },
        { teamId: 'team-2', value: 300 },
      ],
    })
    const undone = gameReducer(awarded, { type: 'UNDO' })
    expect(undone.teams.map((t) => t.score)).toEqual([0, 0, 100])
    expect(undone.usedQuestionIds).toEqual([])
    expect(undone.history).toHaveLength(1)
  })
})

describe('sled runs', () => {
  const opened = () =>
    gameReducer(gameReducer(started(), { type: 'OPEN_QUESTION', questionId: 'sled' }), { type: 'SLED_START', questionId: 'sled' })
  const reveal = (state: GameState, stage: number, answers: Record<string, string>) =>
    gameReducer(state, { type: 'SLED_REVEAL', questionId: 'sled', stage, answers })

  it('records each revealed run in order and advances on NEXT', () => {
    const first = reveal(opened(), 0, { 'team-1': 'Rudolph' })
    expect(first.sledRuns.sled).toEqual({ started: true, stage: 0, answers: [{ 'team-1': 'Rudolph' }], allowed: [], corrections: {}, ratings: {}, shown: [] })
    const second = gameReducer(first, { type: 'SLED_NEXT', questionId: 'sled' })
    expect(second.sledRuns.sled.stage).toBe(1)
  })

  it('saves a close answer the host accepted, corrected to the listed answer', () => {
    const first = reveal(opened(), 0, { 'team-1': 'Rulodph' })
    const fixed = gameReducer(first, { type: 'SLED_CORRECT', questionId: 'sled', stage: 0, teamId: 'team-1', text: 'Rudolph' })
    expect(fixed.sledRuns.sled.corrections).toEqual({ '0:team-1': 'Rudolph' })
    // Not for a run that hasn't been revealed.
    expect(gameReducer(fixed, { type: 'SLED_CORRECT', questionId: 'sled', stage: 3, teamId: 'team-1', text: 'Rudolph' })).toBe(fixed)
  })

  it('ignores reveals out of order and NEXT before the current run is revealed', () => {
    const state = opened()
    expect(reveal(state, 1, { 'team-1': 'x' })).toBe(state)
    expect(gameReducer(state, { type: 'SLED_NEXT', questionId: 'sled' })).toBe(state)
    const revealed = reveal(state, 0, {})
    expect(reveal(revealed, 0, { 'team-1': 'again' })).toBe(revealed)
  })

  it('lets the host give an unlisted answer a trail, and change it', () => {
    const revealed = reveal(opened(), 0, { 'team-2': 'Olive' })
    const rated = gameReducer(revealed, { type: 'SLED_RATE', questionId: 'sled', stage: 0, teamId: 'team-2', tier: 'blue' })
    expect(rated.sledRuns.sled.ratings).toEqual({ '0:team-2': 'blue' })
    expect(gameReducer(rated, { type: 'SLED_RATE', questionId: 'sled', stage: 0, teamId: 'team-2', tier: 'blue' })).toBe(rated)
    const changed = gameReducer(rated, { type: 'SLED_RATE', questionId: 'sled', stage: 0, teamId: 'team-2', tier: 'doubleBlack' })
    expect(changed.sledRuns.sled.ratings).toEqual({ '0:team-2': 'doubleBlack' })
    const notRevealed = opened()
    expect(gameReducer(notRevealed, { type: 'SLED_RATE', questionId: 'sled', stage: 0, teamId: 'team-2', tier: 'blue' })).toBe(notRevealed)
  })

  it('keeps progress after awarding (so an undo can re-award) but clears it for a new game', () => {
    const revealed = reveal(opened(), 0, { 'team-1': 'Rudolph' })
    const awarded = gameReducer(revealed, { type: 'AWARD_MANY', questionId: 'sled', awards: [{ teamId: 'team-1', value: 50 }] })
    expect(awarded.sledRuns.sled.answers).toHaveLength(1)
    expect(gameReducer(awarded, { type: 'RESET' }).sledRuns).toEqual({})
  })
})

describe('revealing Sled Run answers one team at a time', () => {
  const closed = () => {
    const opened = gameReducer(started(), { type: 'OPEN_QUESTION', questionId: 'sled' })
    const go = gameReducer(opened, { type: 'SLED_START', questionId: 'sled' })
    return gameReducer(go, { type: 'SLED_REVEAL', questionId: 'sled', stage: 0, answers: { 'team-1': 'Rudolph' } })
  }

  it('reveals teams one at a time, once each, only after answering has closed', () => {
    const notClosed = gameReducer(started(), { type: 'OPEN_QUESTION', questionId: 'sled' })
    expect(gameReducer(notClosed, { type: 'SLED_SHOW', questionId: 'sled', teamId: 'team-1' }).sledRuns).toEqual({})

    const one = gameReducer(closed(), { type: 'SLED_SHOW', questionId: 'sled', teamId: 'team-2' })
    expect(one.sledRuns.sled.shown).toEqual(['team-2'])
    expect(gameReducer(one, { type: 'SLED_SHOW', questionId: 'sled', teamId: 'team-2' })).toBe(one)
    expect(gameReducer(one, { type: 'SLED_SHOW', questionId: 'sled', teamId: 'ghost' })).toBe(one)
  })

  it('starts the next run with every answer hidden again', () => {
    const shown = gameReducer(closed(), { type: 'SLED_SHOW', questionId: 'sled', teamId: 'team-1' })
    const next = gameReducer(shown, { type: 'SLED_NEXT', questionId: 'sled' })
    expect(next.sledRuns.sled).toMatchObject({ stage: 1, shown: [] })
  })
})

describe('Sled Race intro', () => {
  it('waits on the intro until the host starts the race, and only starts once', () => {
    const opened = gameReducer(started(), { type: 'OPEN_QUESTION', questionId: 'sled' })
    const early = gameReducer(opened, { type: 'SLED_REVEAL', questionId: 'sled', stage: 0, answers: { 'team-1': 'x' } })
    expect(early).toBe(opened)

    const go = gameReducer(opened, { type: 'SLED_START', questionId: 'sled' })
    expect(go.sledRuns.sled.started).toBe(true)
    expect(gameReducer(go, { type: 'SLED_START', questionId: 'sled' })).toBe(go)
    const closed = gameReducer(go, { type: 'SLED_REVEAL', questionId: 'sled', stage: 0, answers: { 'team-1': 'x' } })
    expect(closed.sledRuns.sled.answers).toHaveLength(1)
  })
})

describe('Daily Tens actions', () => {
  const opened = () => gameReducer(started(), { type: 'OPEN_QUESTION', questionId: 't' })

  it('only records guesses once started and until the host ends it', () => {
    const early = gameReducer(opened(), { type: 'TENS_GUESS', questionId: 't', teamId: 'team-1', text: 'Mojito' })
    expect(early.tensRuns).toEqual({})
    const go = gameReducer(opened(), { type: 'TENS_START', questionId: 't' })
    const guessed = gameReducer(go, { type: 'TENS_GUESS', questionId: 't', teamId: 'team-1', text: '  Mojito ' })
    expect(guessed.tensRuns.t.guesses).toEqual([{ teamId: 'team-1', text: 'Mojito' }])
    expect(gameReducer(guessed, { type: 'TENS_GUESS', questionId: 't', teamId: 'ghost', text: 'x' })).toBe(guessed)
    const ended = gameReducer(guessed, { type: 'TENS_END', questionId: 't' })
    expect(gameReducer(ended, { type: 'TENS_GUESS', questionId: 't', teamId: 'team-2', text: 'x' })).toBe(ended)
  })
})

describe('Bar for Bar actions', () => {
  const go = () =>
    gameReducer(gameReducer(started(), { type: 'OPEN_QUESTION', questionId: 'b' }), { type: 'BARS_START', questionId: 'b' })

  it('records results in order, hides lyrics each new turn, stops at the last turn, and can step back', () => {
    const shown = gameReducer(go(), { type: 'BARS_LYRICS', questionId: 'b', shown: true })
    expect(shown.barsRuns.b.lyricsShown).toBe(true)
    const one = gameReducer(shown, { type: 'BARS_RESULT', questionId: 'b', correct: true, turns: 2 })
    expect(one.barsRuns.b).toMatchObject({ results: [true], lyricsShown: false })
    const two = gameReducer(one, { type: 'BARS_RESULT', questionId: 'b', correct: false, turns: 2 })
    expect(gameReducer(two, { type: 'BARS_RESULT', questionId: 'b', correct: true, turns: 2 })).toBe(two)
    expect(gameReducer(two, { type: 'BARS_BACK', questionId: 'b' }).barsRuns.b.results).toEqual([true])
  })

  it('ignores results before the round starts', () => {
    const opened = gameReducer(started(), { type: 'OPEN_QUESTION', questionId: 'b' })
    expect(gameReducer(opened, { type: 'BARS_RESULT', questionId: 'b', correct: true, turns: 9 }).barsRuns).toEqual({})
  })
})

describe('Bar for Bar reopened', () => {
  const open = (state: ReturnType<typeof started>) => gameReducer(state, { type: 'OPEN_QUESTION', questionId: 'b' })
  const back = (state: ReturnType<typeof started>) => gameReducer(state, { type: 'CANCEL_QUESTION' })

  it('goes back to the rules slide if nobody has been scored yet', () => {
    const begun = gameReducer(gameReducer(open(started()), { type: 'BARS_START', questionId: 'b' }), {
      type: 'BARS_PICK',
      questionId: 'b',
      turn: 0,
      song: 1,
    })
    expect(open(back(begun)).barsRuns.b).toBeUndefined()
  })

  it('keeps its place once a rep has been scored', () => {
    const begun = gameReducer(gameReducer(open(started()), { type: 'BARS_START', questionId: 'b' }), {
      type: 'BARS_RESULT',
      questionId: 'b',
      correct: true,
      turns: 9,
    })
    expect(open(back(begun)).barsRuns.b.results).toEqual([true])
  })
})

describe('Bar for Bar wheel', () => {
  const go = () =>
    gameReducer(gameReducer(started(), { type: 'OPEN_QUESTION', questionId: 'b' }), { type: 'BARS_START', questionId: 'b' })

  it('records one pick for the turn being played', () => {
    const picked = gameReducer(go(), { type: 'BARS_PICK', questionId: 'b', turn: 0, song: 2 })
    expect(picked.barsRuns.b.picks).toEqual([2])
    expect(gameReducer(picked, { type: 'BARS_PICK', questionId: 'b', turn: 0, song: 1 })).toBe(picked)
    expect(gameReducer(picked, { type: 'BARS_PICK', questionId: 'b', turn: 3, song: 1 })).toBe(picked)
    const next = gameReducer(picked, { type: 'BARS_RESULT', questionId: 'b', correct: true, turns: 9 })
    expect(gameReducer(next, { type: 'BARS_PICK', questionId: 'b', turn: 1, song: 0 }).barsRuns.b.picks).toEqual([2, 0])
  })
})

describe('Bar for Bar bonus steps', () => {
  const begun = () =>
    gameReducer(gameReducer(started(), { type: 'OPEN_QUESTION', questionId: 'b' }), { type: 'BARS_START', questionId: 'b' })
  const bonus = (state: ReturnType<typeof begun>, step: Parameters<typeof gameReducer>[1] extends infer A ? A : never) =>
    gameReducer(state, step)

  it('records bonus steps once, only after the round starts, and Back undoes the latest first', () => {
    const notStarted = gameReducer(started(), { type: 'BARS_BONUS', questionId: 'b', step: { kind: 'gamble', gamble: true } })
    expect(notStarted.barsRuns.b).toBeUndefined()

    const scored = gameReducer(begun(), { type: 'BARS_RESULT', questionId: 'b', correct: true, turns: 6 })
    const gambled = bonus(scored, { type: 'BARS_BONUS', questionId: 'b', step: { kind: 'gamble', gamble: true } })
    const chose = bonus(gambled, { type: 'BARS_BONUS', questionId: 'b', step: { kind: 'category', category: 1 } })
    expect(chose.barsRuns.b.bonus).toMatchObject({ gamble: true, category: 1 })

    const back = gameReducer(chose, { type: 'BARS_BACK', questionId: 'b' })
    expect(back.barsRuns.b.bonus).toMatchObject({ gamble: true, category: null })
    const back2 = gameReducer(gameReducer(back, { type: 'BARS_BACK', questionId: 'b' }), { type: 'BARS_BACK', questionId: 'b' })
    // With the bonus cleared, Back goes on to the round turns.
    expect(back2.barsRuns.b).toMatchObject({ results: [], bonus: { gamble: null } })
  })
})

describe('Bar for Bar start over', () => {
  it('clears the tile so it opens on the rules slide again', () => {
    const played = gameReducer(
      gameReducer(gameReducer(started(), { type: 'OPEN_QUESTION', questionId: 'b' }), { type: 'BARS_START', questionId: 'b' }),
      { type: 'BARS_RESULT', questionId: 'b', correct: true, turns: 6 },
    )
    expect(played.barsRuns.b.results).toEqual([true])
    expect(gameReducer(played, { type: 'BARS_RESET', questionId: 'b' }).barsRuns.b).toBeUndefined()
  })
})

describe('Bar for Bar previous step', () => {
  it('keeps the redone turn\'s song but clears later picks, so the next rep spins again', () => {
    let state = gameReducer(gameReducer(started(), { type: 'OPEN_QUESTION', questionId: 'b' }), { type: 'BARS_START', questionId: 'b' })
    state = gameReducer(state, { type: 'BARS_PICK', questionId: 'b', turn: 0, song: 2 })
    state = gameReducer(state, { type: 'BARS_RESULT', questionId: 'b', correct: true, turns: 6 })
    state = gameReducer(state, { type: 'BARS_PICK', questionId: 'b', turn: 1, song: 0 })
    expect(state.barsRuns.b.picks).toEqual([2, 0])

    state = gameReducer(state, { type: 'BARS_BACK', questionId: 'b' })
    expect(state.barsRuns.b).toMatchObject({ results: [], picks: [2] })
    state = gameReducer(state, { type: 'BARS_RESULT', questionId: 'b', correct: false, turns: 6 })
    state = gameReducer(state, { type: 'BARS_PICK', questionId: 'b', turn: 1, song: 1 })
    expect(state.barsRuns.b.picks).toEqual([2, 1])
  })
})

describe('Trivia Crack actions', () => {
  const go = () =>
    gameReducer(gameReducer(started(), { type: 'OPEN_QUESTION', questionId: 'c' }), { type: 'CRACK_START', questionId: 'c' })
  const answer = (state: GameState, teamId: string, subject: 'math' | 'science', text: string) =>
    gameReducer(state, { type: 'CRACK_ANSWER', questionId: 'c', teamId, subject, text })

  it('records each team’s answers once started, first answer per subject locked, until answering closes', () => {
    const early = gameReducer(started(), { type: 'CRACK_ANSWER', questionId: 'c', teamId: 'team-1', subject: 'math', text: '4' })
    expect(early.crackRuns).toEqual({})
    const one = answer(go(), 'team-1', 'math', '  4 ')
    expect(one.crackRuns.c.answers).toEqual({ 'team-1': { math: '4' } })
    expect(answer(one, 'team-1', 'math', '5')).toBe(one)
    expect(answer(one, 'ghost', 'math', '5')).toBe(one)
    expect(answer(one, 'team-2', 'math', '  ')).toBe(one)
    const closed = gameReducer(one, { type: 'CRACK_CLOSE', questionId: 'c' })
    expect(closed.crackRuns.c.closed).toBe(true)
    expect(answer(closed, 'team-2', 'science', 'Water')).toBe(closed)
  })

  it('lets the host call answers after answering closes, and change a call until that subject is revealed', () => {
    const mark = (state: GameState, subject: 'math' | 'science', correct: boolean) =>
      gameReducer(state, { type: 'CRACK_MARK', questionId: 'c', subject, teamId: 'team-1', correct, subjects: ['math', 'science'] })
    const open = go()
    expect(mark(open, 'math', true)).toBe(open)
    const closed = gameReducer(go(), { type: 'CRACK_CLOSE', questionId: 'c' })
    const right = mark(closed, 'math', true)
    expect(right.crackRuns.c.marks).toEqual({ 'math:team-1': true })
    expect(mark(right, 'math', false).crackRuns.c.marks).toEqual({ 'math:team-1': false })
    const shown = gameReducer(right, { type: 'CRACK_REVEAL', questionId: 'c', subjects: 2 })
    expect(shown.crackRuns.c.revealed).toBe(1)
    expect(mark(shown, 'math', false)).toBe(shown)
    expect(mark(shown, 'science', true).crackRuns.c.marks['science:team-1']).toBe(true)
  })

  it('reveals subjects one at a time, only after answering closes, and stops after the last', () => {
    expect(gameReducer(go(), { type: 'CRACK_REVEAL', questionId: 'c', subjects: 2 }).crackRuns.c.revealed).toBe(0)
    const closed = gameReducer(go(), { type: 'CRACK_CLOSE', questionId: 'c' })
    const once = gameReducer(closed, { type: 'CRACK_REVEAL', questionId: 'c', subjects: 2 })
    const twice = gameReducer(once, { type: 'CRACK_REVEAL', questionId: 'c', subjects: 2 })
    expect(twice.crackRuns.c.revealed).toBe(2)
    expect(gameReducer(twice, { type: 'CRACK_REVEAL', questionId: 'c', subjects: 2 })).toBe(twice)
  })
})

describe('Math Ladder actions', () => {
  const closed = () =>
    gameReducer(
      gameReducer(gameReducer(started(), { type: 'OPEN_QUESTION', questionId: 'c' }), { type: 'CRACK_START', questionId: 'c' }),
      { type: 'CRACK_CLOSE', questionId: 'c' },
    )
  const reveal = (state: GameState) => gameReducer(state, { type: 'CRACK_REVEAL', questionId: 'c', subjects: 4 })
  const atLadder = () => reveal(reveal(reveal(closed())))
  const go = () => gameReducer(atLadder(), { type: 'CRACK_LADDER_START', questionId: 'c', at: 5000, position: 3 })
  const climb = (state: GameState, step: number) => gameReducer(state, { type: 'CRACK_LADDER_CLIMB', questionId: 'c', teamId: 'team-1', step })
  const slip = (state: GameState, step: number) => gameReducer(state, { type: 'CRACK_LADDER_SLIP', questionId: 'c', teamId: 'team-1', step })
  const climber = (state: GameState) => state.crackRuns.c.ladder.climbers['team-1']

  it('starts only once the subjects before it are revealed', () => {
    const early = gameReducer(closed(), { type: 'CRACK_LADDER_START', questionId: 'c', at: 5000, position: 3 })
    expect(early.crackRuns.c.ladder.startedAt).toBeNull()
    expect(go().crackRuns.c.ladder).toEqual({ startedAt: 5000, over: false, climbers: {} })
    expect(gameReducer(go(), { type: 'CRACK_LADDER_START', questionId: 'c', at: 9000, position: 3 }).crackRuns.c.ladder.startedAt).toBe(5000)
  })

  it('climbs a rung for each sum solved, in order', () => {
    const one = climb(go(), 0)
    expect(climber(one)).toEqual({ step: 1, height: 1, slippedOn: null })
    expect(climb(one, 0)).toBe(one)
    expect(climb(one, 5)).toBe(one)
    expect(climber(climb(one, 1))).toEqual({ step: 2, height: 2, slippedOn: null })
  })

  it('slips a rung on the first miss of a sum only, and never below the ground', () => {
    const two = climb(climb(go(), 0), 1)
    const slipped = slip(two, 2)
    expect(climber(slipped)).toEqual({ step: 2, height: 1, slippedOn: 2 })
    expect(slip(slipped, 2)).toBe(slipped)
    const fixed = climb(slipped, 2)
    expect(climber(fixed)).toEqual({ step: 3, height: 2, slippedOn: 2 })
    expect(climber(slip(fixed, 3))).toEqual({ step: 3, height: 1, slippedOn: 3 })
    expect(climber(slip(go(), 0))).toEqual({ step: 0, height: 0, slippedOn: 0 })
  })

  it('checks a typed answer against that sum: right climbs, wrong slips', () => {
    const answer = raceProblem('c', 0).answer
    const tryIt = (state: GameState, text: string, step = 0) =>
      gameReducer(state, { type: 'CRACK_LADDER_TRY', questionId: 'c', teamId: 'team-1', step, text })
    expect(climber(tryIt(go(), String(answer)))).toEqual({ step: 1, height: 1, slippedOn: null })
    expect(climber(tryIt(tryIt(go(), String(answer)), '9999', 1))).toEqual({ step: 1, height: 0, slippedOn: 1 })
  })

  it('stops climbing when the ladder ends, which reveals it', () => {
    const ended = gameReducer(climb(go(), 0), { type: 'CRACK_LADDER_END', questionId: 'c', subjects: 4 })
    expect(ended.crackRuns.c.ladder.over).toBe(true)
    expect(ended.crackRuns.c.revealed).toBe(4)
    expect(climb(ended, 1)).toBe(ended)
    expect(slip(ended, 1)).toBe(ended)
  })
})
