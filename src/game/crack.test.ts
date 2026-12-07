import { describe, expect, it } from 'vitest'
import { crackAnswerSubject, crackAnswerId, crackStatus, EMPTY_CRACK_PROGRESS, hasLockedIn, markKey, parseLadderTry } from './crack'
import type { CrackProgress, CrackQuestion } from './types'

const crack: CrackQuestion = {
  id: 'trivia-100',
  kind: 'crack',
  value: 100,
  title: 'Trivia Crack',
  questions: [
    { subject: 'math', prompt: '2 + 2?', answer: '4' },
    { subject: 'science', prompt: 'H2O is?', answer: 'Water' },
    { subject: 'geography', prompt: 'Capital of France?', answer: 'Paris' },
    { subject: 'history', prompt: 'First US president?', answer: 'George Washington' },
  ],
}
// Team 2 picked the tile, so it goes first; then team 3, then team 1.
const ORDER = ['team-2', 'team-3', 'team-1']
const allIn = (teamId: string) => ({ math: 'a', science: 'b', geography: 'c', history: 'd', teamId })

const everyoneAnswered = Object.fromEntries(ORDER.map((t) => [t, { math: 'x', science: 'x', geography: 'x', history: 'x' }]))
const judged = (marks: Record<string, boolean>, revealed = 0): CrackProgress => ({
  ...EMPTY_CRACK_PROGRESS,
  started: true,
  closed: true,
  answers: everyoneAnswered,
  marks,
  revealed,
})

describe('phone answer ids', () => {
  it('tag each answer with its subject, and read it back only for this tile', () => {
    expect(crackAnswerId(crack.id, 'geography')).toBe('trivia-100:geography')
    expect(crackAnswerSubject(crack, 'trivia-100:geography')).toBe('geography')
    expect(crackAnswerSubject(crack, 'trivia-200:geography')).toBeNull()
    expect(crackAnswerSubject(crack, 'trivia-100:art')).toBeNull()
    expect(crackAnswerSubject(crack, 'trivia-100')).toBeNull()
  })
})

describe('Math Ladder phone answers', () => {
  it('read the sum number and the typed answer, only for this tile', () => {
    expect(parseLadderTry(crack, 'trivia-100:ladder', '12:56')).toEqual({ step: 12, text: '56' })
    expect(parseLadderTry(crack, 'trivia-200:ladder', '12:56')).toBeNull()
    expect(parseLadderTry(crack, 'trivia-100:ladder', 'nope')).toBeNull()
  })
})

describe('hasLockedIn', () => {
  it('needs an answer for every subject', () => {
    const { teamId: _, ...four } = allIn('team-1')
    expect(hasLockedIn(crack, { ...EMPTY_CRACK_PROGRESS, answers: { 'team-1': four } }, 'team-1')).toBe(true)
    expect(hasLockedIn(crack, { ...EMPTY_CRACK_PROGRESS, answers: { 'team-1': { math: '4' } } }, 'team-1')).toBe(false)
    expect(hasLockedIn(crack, EMPTY_CRACK_PROGRESS, 'team-1')).toBe(false)
  })
})

describe('out-loud subjects', () => {
  const aloud: CrackQuestion = {
    ...crack,
    questions: crack.questions.map((q) => (q.subject === 'science' ? { ...q, aloud: true } : q)),
  }

  it('need no typed answer to lock in', () => {
    const three = { math: '4', geography: 'Paris', history: 'Washington' }
    expect(hasLockedIn(aloud, { ...EMPTY_CRACK_PROGRESS, answers: { 'team-1': three } }, 'team-1')).toBe(true)
    expect(hasLockedIn(crack, { ...EMPTY_CRACK_PROGRESS, answers: { 'team-1': three } }, 'team-1')).toBe(false)
  })

  it('wait for the host to call every team, since nothing is typed', () => {
    const progress = { ...judged({}), answers: {} }
    const science = crackStatus(aloud, progress, ORDER).rounds[1]
    expect(science.marks).toEqual({ 'team-2': null, 'team-3': null, 'team-1': null })
    expect(science.decided).toBe(false)
    const called = { ...progress, marks: { [markKey('science', 'team-2')]: false, [markKey('science', 'team-3')]: true } }
    expect(crackStatus(aloud, called, ORDER).rounds[1]).toMatchObject({ winner: 'team-3', decided: true })
  })
})

describe('crackStatus', () => {
  it('moves from ready to answering to judging to done', () => {
    expect(crackStatus(crack, EMPTY_CRACK_PROGRESS, ORDER).stage).toBe('ready')
    expect(crackStatus(crack, { ...EMPTY_CRACK_PROGRESS, started: true }, ORDER).stage).toBe('answering')
    expect(crackStatus(crack, judged({}), ORDER).stage).toBe('judging')
    expect(crackStatus(crack, judged({}, 4), ORDER).stage).toBe('done')
  })

  it('splits the tile into four equal pieces', () => {
    expect(crackStatus(crack, EMPTY_CRACK_PROGRESS, ORDER).piece).toBe(25)
    expect(crackStatus({ ...crack, value: 400 }, EMPTY_CRACK_PROGRESS, ORDER).piece).toBe(100)
  })

  it('gives a subject to the picking team when it is right, even if others are too', () => {
    const status = crackStatus(crack, judged({ [markKey('math', 'team-2')]: true, [markKey('math', 'team-3')]: true }), ORDER)
    expect(status.rounds[0]).toMatchObject({ subject: 'math', winner: 'team-2', decided: true })
  })

  it('trickles a missed subject down to the next team in turn that got it', () => {
    const marks = {
      [markKey('science', 'team-2')]: false,
      [markKey('science', 'team-3')]: false,
      [markKey('science', 'team-1')]: true,
    }
    expect(crackStatus(crack, judged(marks), ORDER).rounds[1]).toMatchObject({ winner: 'team-1', decided: true })
  })

  it('waits for the host to call a team before passing over it', () => {
    const marks = { [markKey('geography', 'team-3')]: true }
    expect(crackStatus(crack, judged(marks), ORDER).rounds[2]).toMatchObject({ winner: null, decided: false })
  })

  it('counts a blank answer as wrong without a call, so it passes straight on', () => {
    const answers = { ...everyoneAnswered, 'team-2': { math: '', science: 'x', geography: 'x', history: 'x' } }
    const progress = { ...judged({ [markKey('math', 'team-3')]: true }), answers }
    expect(crackStatus(crack, progress, ORDER).rounds[0]).toMatchObject({ winner: 'team-3', decided: true })
    expect(crackStatus(crack, progress, ORDER).rounds[0].marks['team-2']).toBe(false)
  })

  it('decides "nobody" once every team is called wrong', () => {
    const marks = Object.fromEntries(ORDER.map((t) => [markKey('history', t), false]))
    expect(crackStatus(crack, judged(marks), ORDER).rounds[3]).toMatchObject({ winner: null, decided: true })
  })

  it('reveals in order: the next subject can be revealed once its winner is known', () => {
    const marks = { [markKey('math', 'team-2')]: true }
    expect(crackStatus(crack, judged(marks), ORDER)).toMatchObject({ next: 0, canReveal: true })
    expect(crackStatus(crack, judged({}), ORDER)).toMatchObject({ next: 0, canReveal: false })
    expect(crackStatus(crack, judged(marks, 1), ORDER)).toMatchObject({ next: 1, canReveal: false })
    expect(crackStatus(crack, judged(marks, 4), ORDER)).toMatchObject({ next: null, canReveal: false })
  })

  it('pays out only revealed subjects, a quarter each, and the full tile for all four', () => {
    const sweep = Object.fromEntries(crack.questions.map((q) => [markKey(q.subject, 'team-2'), true]))
    expect(crackStatus(crack, judged(sweep, 2), ORDER).totals).toEqual({ 'team-2': 50, 'team-3': 0, 'team-1': 0 })
    expect(crackStatus(crack, judged(sweep, 4), ORDER).awards).toEqual([{ teamId: 'team-2', value: 100 }])
    const split = { ...sweep, [markKey('history', 'team-2')]: false, [markKey('history', 'team-3')]: true }
    expect(crackStatus(crack, judged(split, 4), ORDER).awards).toEqual([
      { teamId: 'team-2', value: 75 },
      { teamId: 'team-3', value: 25 },
    ])
  })

  it('lists the teams that have locked in all four answers', () => {
    const { teamId: _, ...four } = allIn('team-1')
    const progress = { ...EMPTY_CRACK_PROGRESS, started: true, answers: { 'team-1': four, 'team-3': { math: '4' } } }
    expect(crackStatus(crack, progress, ORDER).locked).toEqual(['team-1'])
  })
})

describe('the Math Ladder (a Daily Double as the last subject)', () => {
  const ladder: CrackQuestion = {
    ...crack,
    value: 400,
    questions: [
      ...crack.questions.filter((q) => q.subject !== 'math'),
      { subject: 'math', prompt: 'Math Ladder', answer: 'Most climbed in 60 seconds', ladder: { seconds: 60, points: 300 } },
    ],
  }
  const allCalledRight = Object.fromEntries(
    ['science', 'geography', 'history'].map((subject) => [markKey(subject as 'science', 'team-2'), true]),
  )
  const progress = (over: Partial<CrackProgress> = {}): CrackProgress => ({ ...judged(allCalledRight), ...over })

  it('needs no typed answer to lock in, and is worth its own points', () => {
    const three = { science: 'x', geography: 'x', history: 'x' }
    expect(hasLockedIn(ladder, { ...EMPTY_CRACK_PROGRESS, answers: { 'team-1': three } }, 'team-1')).toBe(true)
    expect(crackStatus(ladder, progress(), ORDER).rounds.map((r) => r.points)).toEqual([100, 100, 100, 300])
  })

  it('comes up once the other three are revealed, and waits for the host to start it', () => {
    expect(crackStatus(ladder, progress({ revealed: 2 }), ORDER)).toMatchObject({ stage: 'judging', canReveal: true })
    const ready = crackStatus(ladder, progress({ revealed: 3 }), ORDER)
    expect(ready).toMatchObject({ stage: 'ladder', canReveal: false, ladder: { state: 'waiting', seconds: 60, points: 300 } })
    const climbing = crackStatus(ladder, progress({ revealed: 3, ladder: { startedAt: 1000, over: false, climbers: { 'team-1': { step: 5, height: 4, slippedOn: 2 } } } }), ORDER)
    expect(climbing.ladder).toMatchObject({ state: 'climbing', heights: { 'team-2': 0, 'team-3': 0, 'team-1': 4 }, stuck: [] })
    const stuck = progress({ revealed: 3, ladder: { startedAt: 1000, over: false, climbers: { 'team-1': { step: 5, height: 4, slippedOn: 5 } } } })
    expect(crackStatus(ladder, stuck, ORDER).ladder?.stuck).toEqual(['team-1'])
  })

  it('pays the ladder to whoever is highest when time runs out (ties share it), on top of the other subjects', () => {
    const over = progress({ revealed: 4, ladder: { startedAt: 1000, over: true, climbers: { 'team-1': { step: 11, height: 9, slippedOn: null }, 'team-3': { step: 9, height: 9, slippedOn: null }, 'team-2': { step: 4, height: 4, slippedOn: null } } } })
    const status = crackStatus(ladder, over, ORDER)
    expect(status.stage).toBe('done')
    expect(status.rounds[3]).toMatchObject({ winners: ['team-3', 'team-1'], revealed: true })
    expect(status.awards).toEqual([
      { teamId: 'team-2', value: 300 },
      { teamId: 'team-3', value: 300 },
      { teamId: 'team-1', value: 300 },
    ])
  })
})
