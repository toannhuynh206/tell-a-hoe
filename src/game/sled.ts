/**
 * Sled Race: a Krillion-style rare-answers round. Each run is its own race down a real mountain.
 * Every team locks in one answer; the host reveals them one at a time, and each sledder slides
 * as far down as its answer is rare: a Double Black goes all the way to the lodge. Points add up
 * across the races, and the most points wins.
 */
import { editDistance, normalizeAnswer, type MatchableAnswer } from './answers'
import type { SledProgress, SledQuestion, SledRun, TrailTier } from './types'

export type RunTier = TrailTier | 'offPiste'

export interface TierInfo {
  readonly label: string
  /** Points scored, which is also how far down the mountain (out of 100) the sled stops. */
  readonly points: number
}

export const TIERS: Readonly<Record<RunTier, TierInfo>> = {
  bunny: { label: 'Bunny Hill', points: 10 },
  offPiste: { label: 'Off-Piste', points: 15 },
  green: { label: 'Green', points: 30 },
  blue: { label: 'Blue', points: 60 },
  black: { label: 'Black', points: 85 },
  doubleBlack: { label: 'Double Black', points: 100 },
}

/** The tiers question writers use, from the most common answers to the rarest. */
export const TRAIL_TIERS: readonly TrailTier[] = ['bunny', 'green', 'blue', 'black', 'doubleBlack']

/** A Double Black: all the way down to the lodge. */
export const MAX_RUN_POINTS = TIERS.doubleBlack.points

export interface TrailEntry extends MatchableAnswer {
  readonly tier: TrailTier
}

export interface RunResult {
  /** `hidden`: answering has closed but the host hasn't revealed this team's answer yet. */
  readonly outcome: 'run' | 'wipeout' | 'empty' | 'hidden'
  readonly tier: RunTier | null
  readonly points: number
  /** The listed answer it matched, when it matched one. */
  readonly matched: string | null
  /** A wipeout that's close to a listed answer: the host can accept it as that answer. */
  readonly suggestion: Suggestion | null
}

export interface Suggestion {
  readonly text: string
  readonly tier: TrailTier
}

export interface SledStanding {
  readonly teamId: string
  /** Total points across every race revealed so far. */
  readonly points: number
  readonly results: readonly RunResult[]
}

export const EMPTY_SLED_PROGRESS: SledProgress = { started: false, stage: 0, answers: [], allowed: [], corrections: {}, ratings: {}, shown: [] }

/** Where a Sled Race stands: which race is up, whether answering has closed, and whether it's over. */
export function sledStage(question: SledQuestion, progress: SledProgress) {
  const finished = progress.stage >= question.runs.length
  const index = Math.min(progress.stage, question.runs.length - 1)
  // The intro screen shows until the host starts the race.
  const intro = !progress.started && progress.answers.length === 0
  return { index, finished, intro, revealed: finished || progress.answers.length > progress.stage }
}

/** The next team whose answer the host will reveal on this race, or null if none are left (or answering is still open). */
export function nextToShow(question: SledQuestion, progress: SledProgress, teamIds: readonly string[]): string | null {
  const { finished, revealed } = sledStage(question, progress)
  if (finished || !revealed) return null
  return teamIds.find((id) => !progress.shown.includes(id)) ?? null
}

/** Phones answer against a fresh id each race, so answers never carry over between races. */
export const sledLiveId = (question: SledQuestion, progress: SledProgress): string =>
  sledStage(question, progress).finished ? `${question.id}#results` : `${question.id}#${progress.stage}`

/** Host approvals for answers that weren't listed but are fair, keyed by race and team. */
export const allowKey = (stage: number, teamId: string): string => `${stage}:${teamId}`

/** Every accepted answer on a race's trail map, with its tier. A nested list is one answer plus aliases. */
export function trailEntries(run: SledRun): TrailEntry[] {
  return TRAIL_TIERS.flatMap((t) =>
    (run.answers[t] ?? []).map((answer) => {
      const [text, ...aliases] = typeof answer === 'string' ? [answer] : answer
      return { text, aliases, tier: t }
    }),
  )
}

/** Compared loosely: case, accents, punctuation, a leading "the" and a plural "s" don't matter. */
const loose = (text: string) => normalizeAnswer(text).replace(/s$/, '')
const formsOf = (entry: TrailEntry) => [entry.text, ...(entry.aliases ?? [])]

/** An answer that is on the list, near enough word for word. Typos don't count here: the host decides those. */
export function exactEntry(entries: readonly TrailEntry[], typed: string): TrailEntry | null {
  const guess = loose(typed)
  if (!guess) return null
  return entries.find((e) => formsOf(e).some((f) => loose(f) === guess)) ?? null
}

/** How many letters can be off for a guess this long to still count as close. */
const closeEnough = (length: number) => (length < 4 ? 1 : Math.max(2, Math.round(length * 0.3)))
const words = (text: string) => normalizeAnswer(text).split(' ').filter((w) => w.length > 0)

/**
 * The listed answer a wipeout probably meant: a few letters off ("rulodph" for Rudolph), or part
 * of the name ("Katniss" for Katniss Everdeen). Only a suggestion; the host accepts it or not.
 */
export function suggestEntry(entries: readonly TrailEntry[], typed: string): TrailEntry | null {
  const guess = normalizeAnswer(typed)
  if (guess.length < 2) return null
  const scored = entries.flatMap((entry) =>
    formsOf(entry).map((form) => ({ entry, distance: editDistance(guess, normalizeAnswer(form)) })),
  )
  const closest = scored.reduce<(typeof scored)[number] | null>((top, c) => (top === null || c.distance < top.distance ? c : top), null)
  if (closest && closest.distance <= closeEnough(guess.length)) return closest.entry
  // Part of the name: every word they typed is a whole word of the answer (or the other way round).
  const typedWords = words(typed)
  if (guess.length < 4) return null
  return (
    entries.find((entry) =>
      formsOf(entry).some((form) => {
        const formWords = words(form)
        const inForm = typedWords.every((w) => formWords.includes(w))
        const inTyped = formWords.length > 0 && formWords.every((w) => typedWords.includes(w))
        return inForm || inTyped
      }),
    ) ?? null
  )
}

export interface HostCalls {
  /** Accepted as off-piste (older saves). */
  readonly allowed?: boolean
  /** Accepted as this listed answer. */
  readonly correction?: string | null
  /** Not on the list, but the host judged it valid on this trail. */
  readonly rating?: TrailTier | null
}

export function judgeRun(run: SledRun, typed: string, calls: HostCalls | boolean = {}): RunResult {
  const { allowed = false, correction = null, rating = null } = typeof calls === 'boolean' ? { allowed: calls } : calls
  const none = { matched: null, suggestion: null }
  if (typed.trim() === '') return { outcome: 'empty', tier: null, points: 0, ...none }
  // The host's own call on an unlisted answer beats everything.
  if (rating) return { outcome: 'run', tier: rating, points: TIERS[rating].points, ...none }
  const entries = trailEntries(run)
  // The host accepted it as a listed answer: it's corrected to that answer.
  const match = (correction !== null ? entries.find((e) => e.text === correction) : null) ?? exactEntry(entries, typed)
  if (match) return { outcome: 'run', tier: match.tier, points: TIERS[match.tier].points, matched: match.text, suggestion: null }
  if (allowed) return { outcome: 'run', tier: 'offPiste', points: TIERS.offPiste.points, ...none }
  const near = suggestEntry(entries, typed)
  return { outcome: 'wipeout', tier: null, points: 0, matched: null, suggestion: near ? { text: near.text, tier: near.tier } : null }
}

const HIDDEN: RunResult = { outcome: 'hidden', tier: null, points: 0, matched: null, suggestion: null }

export function describeRun(result: RunResult): string {
  if (result.outcome === 'hidden') return 'Hidden'
  if (result.outcome === 'empty') return 'No answer'
  if (result.outcome === 'wipeout' || !result.tier) return 'Wipeout! Not on the trail map'
  return `${TIERS[result.tier].label}! ${result.points} pts`
}

/** Each team's result on every revealed race, and its points so far. */
export function sledStandings(question: SledQuestion, progress: SledProgress, teamIds: readonly string[]): SledStanding[] {
  return teamIds.map((teamId) => {
    const results = progress.answers.map((answers, stage) =>
      // Answers on the race being revealed stay hidden until the host reveals them.
      stage === progress.stage && !progress.shown.includes(teamId)
        ? HIDDEN
        : judgeRun(question.runs[stage], answers[teamId] ?? '', {
            allowed: progress.allowed.includes(allowKey(stage, teamId)),
            correction: progress.corrections[allowKey(stage, teamId)] ?? null,
            rating: progress.ratings[allowKey(stage, teamId)] ?? null,
          }),
    )
    return { teamId, results, points: results.reduce((sum, r) => sum + r.points, 0) }
  })
}

/** The most points across all the races wins the whole tile. Tied leaders each win it; nobody wins on zero. */
export function sledAwards(
  question: SledQuestion,
  progress: SledProgress,
  teamIds: readonly string[],
): { teamId: string; value: number }[] {
  const standings = sledStandings(question, progress, teamIds)
  const best = Math.max(0, ...standings.map((s) => s.points))
  if (best === 0) return []
  return standings.filter((s) => s.points === best).map((s) => ({ teamId: s.teamId, value: question.value }))
}
