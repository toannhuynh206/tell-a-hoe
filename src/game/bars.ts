/**
 * Bar for Bar rules. Turns go level by level, and within a level team by team. Songs aren't
 * assigned: each level is a pool, and when a rep is ready the host spins a wheel that picks a
 * random song nobody has had yet. The last rep in a level gets whatever song is left. A miss
 * scores nothing but they keep playing.
 */
import { bonusStatus, EMPTY_BONUS, type BonusStatus } from './barsBonus'
import type { BarsProgress, BarsQuestion, BarsSong } from './types'

export const EMPTY_BARS_PROGRESS: BarsProgress = { started: false, lyricsShown: false, results: [], picks: [], bonus: EMPTY_BONUS }

export interface BarsTurn {
  readonly index: number
  /** 0-based level. */
  readonly level: number
  readonly points: number
  readonly teamId: string
}

/** A turn with its song worked out (or still waiting on the wheel). */
export interface BarsCurrentTurn extends BarsTurn {
  readonly levelName: string
  /** Null until the wheel has picked it. */
  readonly song: BarsSong | null
  /** Song indexes in this level that are still in the pool for this turn. */
  readonly remaining: readonly number[]
  /** More than one song left, so the host spins the wheel. */
  readonly needsSpin: boolean
}

/** Every turn in order: each team once per level, as long as the level has enough songs. */
export function barsTurns(question: BarsQuestion, teamIds: readonly string[]): BarsTurn[] {
  return question.levels
    .flatMap((level, li) =>
      teamIds.slice(0, level.songs.length).map((teamId) => ({ level: li, points: level.points, teamId })),
    )
    .map((turn, index) => ({ ...turn, index }))
}

interface Resolved {
  /** The song index each turn plays, or undefined if the wheel hasn't picked it yet. */
  readonly chosen: readonly (number | undefined)[]
  /** For each turn, the song indexes still in its level's pool. */
  readonly remaining: readonly (readonly number[])[]
}

/**
 * Works out every turn's song in order: the wheel's pick if valid, or the only song left in the
 * pool. Picks are stored by turn number; songs used earlier in a level are out of the pool.
 */
function resolveSongs(question: BarsQuestion, turns: readonly BarsTurn[], picks: readonly (number | null)[]): Resolved {
  const used = question.levels.map(() => new Set<number>())
  const chosen: (number | undefined)[] = []
  const remaining: number[][] = []
  for (const turn of turns) {
    const pool = question.levels[turn.level].songs.map((_, i) => i).filter((i) => !used[turn.level].has(i))
    const pick = picks[turn.index]
    const song = pick !== null && pick !== undefined && pool.includes(pick) ? pick : pool.length === 1 ? pool[0] : undefined
    if (song !== undefined) used[turn.level].add(song)
    chosen.push(song)
    remaining.push(pool)
  }
  return { chosen, remaining }
}

/** Song indexes the wheel can land on for a turn (the remaining pool). */
export function wheelOptions(question: BarsQuestion, progress: BarsProgress, teamIds: readonly string[], turn: number): number[] {
  const turns = barsTurns(question, teamIds)
  return [...(resolveSongs(question, turns, progress.picks).remaining[turn] ?? [])]
}

export interface BarsStatus {
  readonly turns: readonly BarsTurn[]
  /** The turn being played, or null once every turn is done. */
  readonly current: BarsCurrentTurn | null
  /** Every round's turn has been played. */
  readonly roundsOver: boolean
  /** The rounds and the bonus are both done: time to give out the points. */
  readonly finished: boolean
  readonly bonus: BonusStatus
  /** Points so far per team, with the bonus applied once it's played. */
  readonly totals: Readonly<Record<string, number>>
  /** Each team's result per level: true, false, or null if not played yet. */
  readonly grid: Readonly<Record<string, readonly (boolean | null)[]>>
}

export function barsStatus(question: BarsQuestion, progress: BarsProgress, teamIds: readonly string[]): BarsStatus {
  const turns = barsTurns(question, teamIds)
  const results = progress.results.slice(0, turns.length)
  const totals = Object.fromEntries(teamIds.map((id) => [id, 0]))
  const grid = Object.fromEntries(teamIds.map((id) => [id, question.levels.map(() => null as boolean | null)]))
  results.forEach((correct, i) => {
    const turn = turns[i]
    grid[turn.teamId] = grid[turn.teamId].map((r, li) => (li === turn.level ? correct : r))
    if (correct) totals[turn.teamId] += turn.points
  })
  const next = turns[results.length]
  let current: BarsCurrentTurn | null = null
  if (next) {
    const { chosen, remaining } = resolveSongs(question, turns, progress.picks)
    const level = question.levels[next.level]
    const index = chosen[next.index]
    current = {
      ...next,
      levelName: level.name ?? `Level ${next.level + 1}`,
      song: index === undefined ? null : level.songs[index],
      remaining: remaining[next.index],
      needsSpin: index === undefined,
    }
  }
  const bonus = bonusStatus(question, progress.bonus, totals, !next, teamIds)
  const finished = !next && ['off', 'skipped', 'done'].includes(bonus.stage)
  return { turns, current, roundsOver: !next, finished, bonus, totals: bonus.totals, grid }
}

/** Every team that scored gets its points when the round is given out. */
export function barsAwards(question: BarsQuestion, progress: BarsProgress, teamIds: readonly string[]) {
  const { totals } = barsStatus(question, progress, teamIds)
  return teamIds.filter((id) => totals[id] > 0).map((teamId) => ({ teamId, value: totals[teamId] }))
}
