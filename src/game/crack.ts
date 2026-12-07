import { raceWinners } from './mathRace'
import type { CrackItem, CrackProgress, CrackQuestion, CrackSubject } from './types'

/** The subjects, in the order they're played and revealed. */
export const CRACK_SUBJECTS: readonly CrackSubject[] = ['math', 'science', 'geography', 'history']

/** Each subject's look: a little character with its own name and color, like a cast of feelings. */
export const SUBJECT_INFO: Readonly<Record<CrackSubject, { readonly label: string; readonly buddy: string }>> = {
  math: { label: 'Math', buddy: 'Digit' },
  science: { label: 'Science', buddy: 'Fizz' },
  geography: { label: 'Geography', buddy: 'Globe' },
  history: { label: 'History', buddy: 'Scroll' },
}

export const EMPTY_CRACK_PROGRESS: CrackProgress = {
  started: false,
  closed: false,
  answers: {},
  marks: {},
  revealed: 0,
  ladder: { startedAt: null, over: false, climbers: {} },
}

export const markKey = (subject: CrackSubject, teamId: string): string => `${subject}:${teamId}`

/** Phones send each answer under the tile id plus its subject, e.g. "trivia-100:math". */
export const crackAnswerId = (questionId: string, subject: CrackSubject): string => `${questionId}:${subject}`

/** The subject a phone answer is for, or null when it isn't one of this tile's. */
/** The Math Ladder's phone answers come in under "trivia-400:ladder" as "step:number". */
export const ladderAnswerId = (questionId: string): string => `${questionId}:ladder`

export function parseLadderTry(question: CrackQuestion, answerId: string, text: string): { step: number; text: string } | null {
  if (answerId !== ladderAnswerId(question.id)) return null
  const match = /^(\d{1,4}):(.{1,8})$/.exec(text)
  return match ? { step: Number(match[1]), text: match[2] } : null
}

export function crackAnswerSubject(question: CrackQuestion, answerId: string): CrackSubject | null {
  const prefix = `${question.id}:`
  if (!answerId.startsWith(prefix)) return null
  const subject = answerId.slice(prefix.length)
  return question.questions.some((q) => q.subject === subject) ? (subject as CrackSubject) : null
}

export function hasLockedIn(question: CrackQuestion, progress: CrackProgress, teamId: string): boolean {
  const answers = progress.answers[teamId] ?? {}
  return question.questions.every((q) => q.aloud || q.ladder || (answers[q.subject] ?? '').trim() !== '')
}

export type CrackStage = 'ready' | 'answering' | 'judging' | 'ladder' | 'done'

export interface CrackRound extends CrackItem {
  /** What this subject is worth: a quarter of the tile, or the Math Ladder's own points. */
  readonly points: number
  /** The host's call for each team (null = not called yet; a blank answer is always wrong). */
  readonly marks: Readonly<Record<string, boolean | null>>
  /** Who takes this subject: the first team in turn that's right. */
  readonly winner: string | null
  /** Everyone who takes it: the winner, or every team tied at the top of the Math Ladder. */
  readonly winners: readonly string[]
  /** The winner is settled: someone in turn is right, or every team was called wrong. */
  readonly decided: boolean
  readonly revealed: boolean
}

export interface LadderStatus {
  /** Which subject (index) the ladder is. */
  readonly position: number
  readonly state: 'waiting' | 'climbing' | 'over'
  readonly seconds: number
  readonly points: number
  readonly startedAt: number | null
  /** How high each team is (every team in turn order, 0 if it hasn't climbed). */
  readonly heights: Readonly<Record<string, number>>
  /** The sum each team is on. */
  readonly steps: Readonly<Record<string, number>>
  /** Teams that missed the sum they're on (they slipped and are stuck until they get it). */
  readonly stuck: readonly string[]
}

export interface CrackStatus {
  readonly stage: CrackStage
  /** Points for a regular subject: a quarter of the tile. */
  readonly piece: number
  readonly rounds: readonly CrackRound[]
  readonly locked: readonly string[]
  /** The index of the next subject to reveal, or null once all are revealed. */
  readonly next: number | null
  /** The next subject can be revealed now (the Math Ladder reveals itself when time runs out). */
  readonly canReveal: boolean
  readonly ladder: LadderStatus | null
  /** Points won so far, from revealed subjects only, for every team. */
  readonly totals: Readonly<Record<string, number>>
  readonly awards: readonly { readonly teamId: string; readonly value: number }[]
}

/** Walks the turn order: a right answer takes it, a wrong one passes it on, an uncalled one waits. */
function decide(marks: Readonly<Record<string, boolean | null>>, order: readonly string[]) {
  for (const teamId of order) {
    if (marks[teamId] === null) return { winner: null, decided: false }
    if (marks[teamId]) return { winner: teamId, decided: true }
  }
  return { winner: null, decided: true }
}

function stageOf(progress: CrackProgress, rounds: readonly CrackRound[]): CrackStage {
  if (!progress.started) return 'ready'
  if (!progress.closed) return 'answering'
  if (progress.revealed >= rounds.length) return 'done'
  return rounds[progress.revealed].ladder ? 'ladder' : 'judging'
}

function ladderStatus(question: CrackQuestion, progress: CrackProgress, order: readonly string[]): LadderStatus | null {
  const position = question.questions.findIndex((q) => q.ladder)
  const item = question.questions[position]
  if (!item?.ladder) return null
  const { ladder } = progress
  return {
    position,
    state: ladder.over ? 'over' : ladder.startedAt === null ? 'waiting' : 'climbing',
    seconds: item.ladder.seconds,
    points: item.ladder.points,
    startedAt: ladder.startedAt,
    heights: Object.fromEntries(order.map((teamId) => [teamId, ladder.climbers[teamId]?.height ?? 0])),
    steps: Object.fromEntries(order.map((teamId) => [teamId, ladder.climbers[teamId]?.step ?? 0])),
    stuck: order.filter((teamId) => {
      const climber = ladder.climbers[teamId]
      return climber !== undefined && climber.slippedOn === climber.step
    }),
  }
}

/** The Math Ladder is settled when time runs out: whoever is highest (ties share it). */
function ladderRound(item: CrackItem, ladder: LadderStatus, order: readonly string[], revealed: boolean): CrackRound {
  const winners = ladder.state === 'over' ? raceWinners(ladder.heights) : []
  return {
    ...item,
    points: ladder.points,
    marks: Object.fromEntries(order.map((teamId) => [teamId, null])),
    winner: winners[0] ?? null,
    winners,
    decided: ladder.state === 'over',
    revealed,
  }
}

/** `order` is the answer order for this tile: the team that picked it first, then the rest in turn. */
export function crackStatus(question: CrackQuestion, progress: CrackProgress, order: readonly string[]): CrackStatus {
  const regular = question.questions.filter((q) => !q.ladder).length
  const piece = Math.round(question.value / (regular + (question.questions.length > regular ? 1 : 0)))
  const ladder = ladderStatus(question, progress, order)
  const rounds = question.questions.map((item, i): CrackRound => {
    const revealed = i < progress.revealed
    if (item.ladder && ladder) return ladderRound(item, ladder, order, revealed)
    const marks = Object.fromEntries(
      order.map((teamId) => {
        // A blank answer is wrong without the host having to call it. Out loud, the host calls every team.
        const answered = item.aloud || (progress.answers[teamId]?.[item.subject] ?? '').trim() !== ''
        return [teamId, progress.marks[markKey(item.subject, teamId)] ?? (answered ? null : false)]
      }),
    )
    const { winner, decided } = decide(marks, order)
    return { ...item, points: piece, marks, winner, winners: winner ? [winner] : [], decided, revealed }
  })
  const next = progress.closed && progress.revealed < rounds.length ? progress.revealed : null
  const totals = Object.fromEntries(
    order.map((teamId) => [
      teamId,
      rounds.filter((r) => r.revealed && r.winners.includes(teamId)).reduce((sum, r) => sum + r.points, 0),
    ]),
  )
  return {
    stage: stageOf(progress, rounds),
    piece,
    rounds,
    locked: order.filter((teamId) => hasLockedIn(question, progress, teamId)),
    next,
    canReveal: next !== null && !rounds[next].ladder && rounds[next].decided,
    ladder,
    totals,
    awards: order.filter((teamId) => totals[teamId] > 0).map((teamId) => ({ teamId, value: totals[teamId] })),
  }
}
