/**
 * The in-the-moment state of one open question: typed answers, which teams have missed, and
 * whether the answer has been revealed. Lives only on the host screen (not saved), and resets itself
 * whenever an action arrives for a different question.
 */
export interface LiveRound {
  readonly questionId: string | null
  readonly revealed: boolean
  readonly missed: readonly string[]
  readonly submissions: Readonly<Record<string, string>>
  /** Teams whose phone has locked in an answer. */
  readonly locked: readonly string[]
}

export type LiveRoundAction =
  | { type: 'MISS'; questionId: string; teamId: string }
  | { type: 'PHONE_SUBMIT'; questionId: string; teamId: string; text: string }
  | { type: 'HOST_SET'; questionId: string; teamId: string; text: string }
  | { type: 'REVEAL'; questionId: string }

export const emptyRound = (questionId: string | null): LiveRound => ({
  questionId,
  revealed: false,
  missed: [],
  submissions: {},
  locked: [],
})

/** The round for this question, or a blank one if the stored round belongs to another. */
export const roundFor = (round: LiveRound, questionId: string | null): LiveRound =>
  round.questionId === questionId ? round : emptyRound(questionId)

const addOnce = (list: readonly string[], item: string) => (list.includes(item) ? list : [...list, item])

export function liveRoundReducer(previous: LiveRound, action: LiveRoundAction): LiveRound {
  const round = roundFor(previous, action.questionId)
  switch (action.type) {
    case 'MISS':
      return { ...round, missed: addOnce(round.missed, action.teamId) }
    case 'PHONE_SUBMIT':
      // One answer per team: the first one sent is locked in.
      if (round.revealed || round.locked.includes(action.teamId)) return round
      return {
        ...round,
        submissions: { ...round.submissions, [action.teamId]: action.text },
        locked: [...round.locked, action.teamId],
      }
    case 'HOST_SET':
      return { ...round, submissions: { ...round.submissions, [action.teamId]: action.text } }
    case 'REVEAL':
      return { ...round, revealed: true }
  }
}

/** Whose turn it is to answer: the first team in turn order that hasn't missed yet. */
export const currentAnswerer = (order: readonly string[], missed: readonly string[]): string | null =>
  order.find((teamId) => !missed.includes(teamId)) ?? null
