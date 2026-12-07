import { EMPTY_SLED_PROGRESS, sledLiveId } from './sled'
import { EMPTY_BARS_PROGRESS } from './bars'
import { EMPTY_TENS_PROGRESS } from './tens'
import { EMPTY_CRACK_PROGRESS } from './crack'
import type { BarsProgress, Board, CrackProgress, Category, GameState, Question, SledProgress, Team, TensProgress } from './types'

export interface LocatedQuestion {
  readonly category: Category
  readonly question: Question
}

export function findQuestion(board: Board, questionId: string | null): LocatedQuestion | null {
  if (questionId === null) return null
  for (const category of board.categories) {
    const question = category.questions.find((q) => q.id === questionId)
    if (question) return { category, question }
  }
  return null
}

export const totalQuestions = (board: Board): number =>
  board.categories.reduce((sum, c) => sum + c.questions.length, 0)

const isBonus = (board: Board, question: Question): boolean => board.bonusValues?.includes(question.value) ?? false

/** The board as played: without the bonus rounds (those are opened from the remote). */
export function mainBoard(board: Board): Board {
  if (!board.bonusValues?.length) return board
  return { categories: board.categories.map((c) => ({ ...c, questions: c.questions.filter((q) => !isBonus(board, q)) })) }
}

/** The bonus rounds, in board order. */
export const bonusQuestions = (board: Board): LocatedQuestion[] =>
  board.categories.flatMap((category) => category.questions.filter((q) => isBonus(board, q)).map((question) => ({ category, question })))

/** Questions on the board (bonus rounds aside) not yet played. Ignores saved ids no longer on the board. */
export function remainingQuestions(state: GameState, board: Board): number {
  return mainBoard(board)
    .categories.flatMap((c) => c.questions)
    .filter((q) => !state.usedQuestionIds.includes(q.id)).length
}

export const isBoardCleared = (state: GameState, board: Board): boolean => remainingQuestions(state, board) === 0

/** Teams with the top score. Empty when nobody has scored yet, so no one is crowned at 0. */
export function leaders(teams: readonly Team[]): Team[] {
  if (teams.every((t) => t.score === 0)) return []
  const top = Math.max(...teams.map((t) => t.score))
  return teams.filter((t) => t.score === top)
}

/** Teams sorted by score, highest first, without reordering the original array. */
export const standings = (teams: readonly Team[]): Team[] => [...teams].sort((a, b) => b.score - a.score)

/** Which teams scored on each answered question, in the order they were awarded. */
export function tileWinners(state: GameState): Readonly<Record<string, readonly string[]>> {
  return state.history.reduce<Record<string, readonly string[]>>((acc, e) => {
    if (e.kind !== 'award' || !e.questionId) return acc
    const current = acc[e.questionId] ?? []
    return current.includes(e.teamId) ? acc : { ...acc, [e.questionId]: [...current, e.teamId] }
  }, {})
}

export const sledProgressOf = (state: GameState, questionId: string): SledProgress =>
  state.sledRuns[questionId] ?? EMPTY_SLED_PROGRESS

/** The id phone answers must carry right now: the open question, or the current Sled Run run. */
export function liveQuestionId(state: GameState, board: Board): string | null {
  const located = findQuestion(board, state.activeQuestionId)
  if (!located) return null
  const { question } = located
  return question.kind === 'sled' ? sledLiveId(question, sledProgressOf(state, question.id)) : question.id
}

/** The team whose turn it is to pick a present. Rotates after each finished question. */
export function pickerId(state: GameState): string {
  const n = state.teams.length
  const index = (((state.usedQuestionIds.length + state.pickOffset) % n) + n) % n
  return state.teams[index].id
}

/** Who answers, in order: the team that picked first, then the rest in turn. */
export function answerOrder(state: GameState): string[] {
  const ids = state.teams.map((t) => t.id)
  const start = ids.indexOf(pickerId(state))
  return [...ids.slice(start), ...ids.slice(0, start)]
}

export const tensProgressOf = (state: GameState, questionId: string): TensProgress =>
  state.tensRuns[questionId] ?? EMPTY_TENS_PROGRESS

export const barsProgressOf = (state: GameState, questionId: string): BarsProgress =>
  state.barsRuns[questionId] ?? EMPTY_BARS_PROGRESS

export const crackProgressOf = (state: GameState, questionId: string): CrackProgress =>
  state.crackRuns[questionId] ?? EMPTY_CRACK_PROGRESS

/** The rules slide shows only before the first Trivia Crack tile of the game gets started. */
export const showCrackRules = (state: GameState, questionId: string): boolean =>
  !crackProgressOf(state, questionId).started &&
  !Object.entries(state.crackRuns).some(([id, run]) => id !== questionId && run.started)
