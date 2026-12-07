/**
 * Daily Tens rules. Everything (found items, lives left, who finished first) is worked out by
 * replaying the guesses in the order they arrived, so the saved game is just the list of guesses.
 */
import { matchAnswer, normalizeAnswer, type MatchableAnswer } from './answers'
import type { TensProgress, TensQuestion } from './types'

export const EMPTY_TENS_PROGRESS: TensProgress = { started: false, ended: false, guesses: [] }

export interface TensEntry extends MatchableAnswer {
  /** 1 = most popular. */
  readonly rank: number
}

export interface TensTeam {
  readonly teamId: string
  /** Ranks found so far, in the order the team found them. */
  readonly found: readonly number[]
  readonly livesLeft: number
  /** Wrong guesses, as typed. */
  readonly misses: readonly string[]
  readonly finished: boolean
  readonly out: boolean
}

export interface TensStatus {
  readonly teams: readonly TensTeam[]
  /** Answering has stopped: someone finished, everyone is out, or the host ended it. */
  readonly over: boolean
  /** Who wins the tile: the first team to find all ten, otherwise whoever found the most. */
  readonly winners: readonly string[]
}

export function tensEntries(question: TensQuestion): TensEntry[] {
  return question.answers.map((answer, i) => {
    const [text, ...aliases] = typeof answer === 'string' ? [answer] : answer
    return { text, aliases, rank: i + 1 }
  })
}

/** What a guess turns out to be. */
export type GuessResult =
  | { readonly kind: 'found'; readonly rank: number; readonly text: string }
  | { readonly kind: 'repeat' }
  | { readonly kind: 'miss' }
  | { readonly kind: 'ignored' }

interface Replay {
  readonly teams: Readonly<Record<string, TensTeam>>
  readonly firstFinisher: string | null
}

const blankTeam = (teamId: string, lives: number): TensTeam => ({
  teamId,
  found: [],
  livesLeft: lives,
  misses: [],
  finished: false,
  out: false,
})

function applyGuess(question: TensQuestion, team: TensTeam, text: string): { team: TensTeam; result: GuessResult } {
  if (team.finished || team.out) return { team, result: { kind: 'ignored' } }
  const entries = tensEntries(question)
  const match = matchAnswer(text, entries)
  if (match) {
    if (team.found.includes(match.rank)) return { team, result: { kind: 'repeat' } }
    const found = [...team.found, match.rank]
    return {
      team: { ...team, found, finished: found.length === entries.length },
      result: { kind: 'found', rank: match.rank, text: match.text },
    }
  }
  const guess = normalizeAnswer(text)
  if (guess === '' || team.misses.some((m) => normalizeAnswer(m) === guess)) return { team, result: { kind: 'repeat' } }
  const livesLeft = team.livesLeft - 1
  return { team: { ...team, misses: [...team.misses, text], livesLeft, out: livesLeft <= 0 }, result: { kind: 'miss' } }
}

function replay(question: TensQuestion, progress: TensProgress, teamIds: readonly string[]): Replay {
  const start: Replay = {
    teams: Object.fromEntries(teamIds.map((id) => [id, blankTeam(id, question.lives)])),
    firstFinisher: null,
  }
  return progress.guesses.reduce<Replay>((acc, g) => {
    const team = acc.teams[g.teamId]
    // Once someone finishes, the round is over and later guesses don't count.
    if (!team || acc.firstFinisher) return acc
    const next = applyGuess(question, team, g.text).team
    return {
      teams: { ...acc.teams, [g.teamId]: next },
      firstFinisher: next.finished ? g.teamId : null,
    }
  }, start)
}

export function tensStatus(question: TensQuestion, progress: TensProgress, teamIds: readonly string[]): TensStatus {
  const { teams, firstFinisher } = replay(question, progress, teamIds)
  const list = teamIds.map((id) => teams[id])
  const allDone = list.every((t) => t.finished || t.out)
  const over = progress.started && (firstFinisher !== null || allDone || progress.ended)
  if (!over) return { teams: list, over, winners: [] }
  if (firstFinisher) return { teams: list, over, winners: [firstFinisher] }
  const best = Math.max(0, ...list.map((t) => t.found.length))
  return { teams: list, over, winners: best === 0 ? [] : list.filter((t) => t.found.length === best).map((t) => t.teamId) }
}

/** Would this guess be accepted right now? Used to decide whether to record it. */
export function tensAccepts(question: TensQuestion, progress: TensProgress, teamIds: readonly string[], teamId: string): boolean {
  if (!progress.started) return false
  const status = tensStatus(question, progress, teamIds)
  const team = status.teams.find((t) => t.teamId === teamId)
  return !status.over && team !== undefined && !team.finished && !team.out
}

/** How the latest guess from a team came out (for sounds and phone feedback). */
export function lastGuessResult(question: TensQuestion, progress: TensProgress, teamIds: readonly string[]): GuessResult {
  const last = progress.guesses.at(-1)
  if (!last) return { kind: 'ignored' }
  const before = replay(question, { ...progress, guesses: progress.guesses.slice(0, -1) }, teamIds)
  const team = before.teams[last.teamId]
  if (!team || before.firstFinisher) return { kind: 'ignored' }
  return applyGuess(question, team, last.text).result
}

/** Every answer plus the decoys, alphabetically: the choices in the phone's picker. */
export function wordBank(question: TensQuestion): string[] {
  const words = [...tensEntries(question).map((e) => e.text), ...question.decoys]
  return [...new Set(words)].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }))
}
