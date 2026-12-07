import { BOARD } from '../data/board'
import type { Board, Category } from '../game/types'

/**
 * The real board, with its first column swapped for classic turn-based trivia, so tests can keep
 * covering standard questions (out loud, in turn) even though game night plays Trivia Crack there.
 */
const GENERAL_TRIVIA: Category = {
  id: 'trivia',
  title: 'General Trivia',
  blurb: 'Know it or bluff it.',
  questions: [
    { id: 'trivia-100', kind: 'standard', value: 100, prompt: 'In Home Alone, which city are the McCallisters flying to when they leave Kevin behind?', answer: 'Paris' },
    { id: 'trivia-200', kind: 'standard', value: 200, prompt: 'Which country sends London a giant Christmas tree for Trafalgar Square every year?', answer: 'Norway' },
    { id: 'trivia-300', kind: 'standard', value: 300, prompt: 'This famous "Christmas" song was originally written for Thanksgiving.', answer: 'Jingle Bells' },
    { id: 'trivia-400', kind: 'standard', value: 400, prompt: 'Add up every gift in "The Twelve Days of Christmas," repeats included. How many?', answer: '364' },
  ],
}

export const CLASSIC_BOARD: Board = { categories: [GENERAL_TRIVIA, ...BOARD.categories.slice(1)] }
