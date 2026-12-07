/**
 * Bar for Bar's double-or-nothing bonus. After the rounds, the team with the most Bar for Bar
 * points (the host picks on a tie) can gamble them on one more song: sing it and they double,
 * miss and they're gone. Or keep them. The team calls a category, then the wheel picks the song.
 */
import type { BarsBonusProgress, BarsQuestion, BarsSong } from './types'

export const EMPTY_BONUS: BarsBonusProgress = { teamId: null, gamble: null, category: null, song: null, result: null }

export type BonusStep =
  | { readonly kind: 'team'; readonly teamId: string }
  | { readonly kind: 'gamble'; readonly gamble: boolean }
  | { readonly kind: 'category'; readonly category: number }
  | { readonly kind: 'song'; readonly song: number }
  | { readonly kind: 'result'; readonly correct: boolean }

/** The order steps are taken in, which is also the order Back undoes them (last first). */
const FIELDS = ['teamId', 'gamble', 'category', 'song', 'result'] as const

const FIELD_OF: Record<BonusStep['kind'], (typeof FIELDS)[number]> = {
  team: 'teamId',
  gamble: 'gamble',
  category: 'category',
  song: 'song',
  result: 'result',
}

const valueOf = (step: BonusStep): string | boolean | number => {
  switch (step.kind) {
    case 'team':
      return step.teamId
    case 'gamble':
      return step.gamble
    case 'category':
      return step.category
    case 'song':
      return step.song
    case 'result':
      return step.correct
  }
}

/** Records a step once; a decision already made isn't overwritten (use Back to change it). */
export function applyBonusStep(bonus: BarsBonusProgress, step: BonusStep): BarsBonusProgress {
  const field = FIELD_OF[step.kind]
  return bonus[field] === null ? { ...bonus, [field]: valueOf(step) } : bonus
}

/** Undoes the latest decision, or returns null when there's nothing left to undo. */
export function undoBonusStep(bonus: BarsBonusProgress): BarsBonusProgress | null {
  const last = [...FIELDS].reverse().find((f) => bonus[f] !== null)
  return last ? { ...bonus, [last]: null } : null
}

export type BonusStage =
  /** No bonus, or the rounds aren't over yet. */
  | 'off'
  /** Nobody has any Bar for Bar points, so there's nothing to gamble. */
  | 'skipped'
  /** A tie for the lead: the host picks who gambles. */
  | 'team'
  /** Double or nothing? */
  | 'offer'
  | 'category'
  | 'spin'
  | 'sing'
  | 'done'

export interface BonusStatus {
  readonly stage: BonusStage
  readonly title: string
  /** Teams tied on the most points (one team when there's a clear leader). */
  readonly tied: readonly string[]
  readonly teamId: string | null
  /** The leading team's points, which they're gambling. */
  readonly stake: number
  readonly categories: readonly string[]
  readonly category: number | null
  readonly categoryName: string | null
  /** The bonus song, once the wheel has landed (null if the category has no songs yet). */
  readonly song: BarsSong | null
  /** Song indexes on the wheel for the chosen category. */
  readonly remaining: readonly number[]
  readonly gamble: boolean | null
  readonly result: boolean | null
  /** Final Bar for Bar points per team, with the bonus applied. */
  readonly totals: Readonly<Record<string, number>>
}

const inRange = (index: number | null, length: number): index is number => index !== null && index >= 0 && index < length

export function bonusStatus(
  question: BarsQuestion,
  bonus: BarsBonusProgress,
  roundTotals: Readonly<Record<string, number>>,
  roundsOver: boolean,
  teamIds: readonly string[],
): BonusStatus {
  const categories = question.bonus?.categories ?? []
  const top = Math.max(0, ...teamIds.map((id) => roundTotals[id] ?? 0))
  const tied = top > 0 ? teamIds.filter((id) => roundTotals[id] === top) : []
  const base: BonusStatus = {
    stage: 'off',
    title: question.bonus?.title ?? 'Bonus',
    tied,
    teamId: null,
    stake: top,
    categories: categories.map((c) => c.name),
    category: null,
    categoryName: null,
    song: null,
    remaining: [],
    gamble: null,
    result: null,
    totals: roundTotals,
  }
  if (!question.bonus || !roundsOver) return base
  if (tied.length === 0 || categories.length === 0) return { ...base, stage: 'skipped' }

  const teamId = tied.length === 1 ? tied[0] : bonus.teamId !== null && tied.includes(bonus.teamId) ? bonus.teamId : null
  if (teamId === null) return { ...base, stage: 'team' }
  const withTeam = { ...base, teamId }
  if (bonus.gamble === null) return { ...withTeam, stage: 'offer' }
  if (!bonus.gamble) return { ...withTeam, gamble: false, stage: 'done' }

  if (!inRange(bonus.category, categories.length)) return { ...withTeam, gamble: true, stage: 'category' }
  const chosen = categories[bonus.category]
  const remaining = chosen.songs.map((_, i) => i)
  const songIndex = inRange(bonus.song, remaining.length) ? bonus.song : remaining.length === 1 ? 0 : null
  const picked = {
    ...withTeam,
    gamble: true,
    category: bonus.category,
    categoryName: chosen.name,
    remaining,
    song: songIndex === null ? null : chosen.songs[songIndex],
  }
  // A category with no songs yet skips the wheel: the host plays whatever they like.
  if (songIndex === null && remaining.length > 1) return { ...picked, stage: 'spin' }
  if (bonus.result === null) return { ...picked, stage: 'sing' }
  return {
    ...picked,
    stage: 'done',
    result: bonus.result,
    totals: { ...roundTotals, [teamId]: bonus.result ? top * 2 : 0 },
  }
}

/** One line for the end of the round: what the gamble came to (null if there was no gamble). */
export function bonusOutcome(bonus: BonusStatus, teamName: string): string | null {
  if (bonus.stage !== 'done') return null
  if (!bonus.gamble) return `${teamName} kept their ${bonus.stake}.`
  return bonus.result ? `${teamName} doubled it to ${bonus.stake * 2}!` : `${teamName} lost it all!`
}
