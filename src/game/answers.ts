import { describeMiss, findClosestTeams, parseGuess } from './fermi'
import type { Question } from './types'

export interface Verdict {
  readonly correct: boolean
  readonly points: number
  readonly detail: string
}

export type Verdicts = Readonly<Record<string, Verdict>>

const LEADING_ARTICLE = /^(the|a|an) /

/** Anything that can be matched against a typed answer. */
export interface MatchableAnswer {
  readonly text: string
  /** Other spellings or phrasings that count as this answer. */
  readonly aliases?: readonly string[]
}

/** Lowercase, strip accents, punctuation, extra spaces, and a leading "the/a/an". */
export function normalizeAnswer(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(LEADING_ARTICLE, '')
}

/** Levenshtein distance. */
export function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i]
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      current.push(Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost))
    }
    previous = current
  }
  return previous[b.length]
}

/** Longer words tolerate more typos; very short ones must match exactly. */
const allowedTypos = (length: number) => (length >= 8 ? 2 : length >= 4 ? 1 : 0)

/** Finds which listed answer a typed response means, allowing small typos. Closest wins. */
export function matchAnswer<T extends MatchableAnswer>(typed: string, answers: readonly T[]): T | null {
  const guess = normalizeAnswer(typed)
  if (!guess) return null
  const candidates = answers.flatMap((answer) =>
    [answer.text, ...(answer.aliases ?? [])].map((form) => ({ answer, distance: editDistance(guess, normalizeAnswer(form)) })),
  )
  const best = candidates.reduce<(typeof candidates)[number] | null>(
    (top, c) => (top === null || c.distance < top.distance ? c : top),
    null,
  )
  return best && best.distance <= allowedTypos(guess.length) ? best.answer : null
}

function scoreFermi(answer: number, value: number, entries: readonly [string, string][]): Verdicts {
  const guesses = Object.fromEntries(entries.map(([teamId, text]) => [teamId, parseGuess(text)]))
  const closest = new Set(findClosestTeams(guesses, answer))
  return Object.fromEntries(
    entries.map(([teamId]) => {
      const guess = guesses[teamId]
      if (guess === null) return [teamId, { correct: false, points: 0, detail: 'Not a number' }]
      const won = closest.has(teamId)
      return [teamId, { correct: won, points: won ? value : 0, detail: describeMiss(guess, answer) }]
    }),
  )
}

/**
 * Auto-checks every team's typed answer. Only Fermi estimates are typed and scored here: standard
 * and spelling questions are judged by the host, and Sled Runs score across runs (see sled.ts).
 */
export function scoreSubmissions(question: Question, submissions: Readonly<Record<string, string>>): Verdicts {
  const entries = Object.entries(submissions).filter(([, text]) => text.trim() !== '')
  switch (question.kind) {
    case 'standard':
    case 'spelling':
    case 'sled':
    case 'event':
    case 'tens':
    case 'bars':
    case 'crack':
      return {}
    case 'fermi':
      return scoreFermi(question.numericAnswer, question.value, entries)
  }
}
