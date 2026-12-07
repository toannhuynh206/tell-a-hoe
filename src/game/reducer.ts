import { DEFAULT_SETTINGS, DEFAULT_TEAM_NAMES, MAX_TEAM_NAME_LENGTH, TEAM_COUNT } from './constants'
import { EMPTY_SLED_PROGRESS } from './sled'
import { EMPTY_BARS_PROGRESS } from './bars'
import { applyBonusStep, undoBonusStep, type BonusStep } from './barsBonus'
import { EMPTY_TENS_PROGRESS } from './tens'
import { EMPTY_CRACK_PROGRESS, markKey } from './crack'
import { checkRaceAnswer } from './mathRace'
import type { BarsProgress, CrackProgress, CrackSubject, LadderClimber, GameSettings, GameState, ScoreEvent, SledProgress, Team, TensProgress, TrailTier } from './types'

export type GameAction =
  | { type: 'START_GAME'; teamNames: readonly string[] }
  | { type: 'OPEN_QUESTION'; questionId: string }
  | { type: 'CANCEL_QUESTION' }
  | { type: 'COMPLETE_QUESTION' }
  | { type: 'AWARD'; teamId: string; questionId: string; value: number }
  | { type: 'AWARD_MANY'; questionId: string; awards: readonly { teamId: string; value: number }[] }
  | { type: 'PENALIZE'; teamId: string; questionId: string; value: number }
  | { type: 'ADJUST_SCORE'; teamId: string; delta: number }
  | { type: 'UNDO' }
  | { type: 'RENAME_TEAM'; teamId: string; name: string }
  | { type: 'UPDATE_SETTINGS'; settings: Partial<GameSettings> }
  | { type: 'SLED_REVEAL'; questionId: string; stage: number; answers: Readonly<Record<string, string>> }
  | { type: 'SLED_RATE'; questionId: string; stage: number; teamId: string; tier: TrailTier }
  | { type: 'SLED_CORRECT'; questionId: string; stage: number; teamId: string; text: string }
  | { type: 'SLED_NEXT'; questionId: string }
  | { type: 'SLED_SHOW'; questionId: string; teamId: string }
  | { type: 'SLED_START'; questionId: string }
  | { type: 'BARS_START'; questionId: string }
  | { type: 'BARS_LYRICS'; questionId: string; shown: boolean }
  | { type: 'BARS_RESULT'; questionId: string; correct: boolean; turns: number }
  | { type: 'BARS_BACK'; questionId: string }
  | { type: 'BARS_PICK'; questionId: string; turn: number; song: number }
  | { type: 'BARS_BONUS'; questionId: string; step: BonusStep }
  | { type: 'BARS_RESET'; questionId: string }
  | { type: 'TENS_START'; questionId: string }
  | { type: 'TENS_GUESS'; questionId: string; teamId: string; text: string }
  | { type: 'TENS_END'; questionId: string }
  | { type: 'CRACK_START'; questionId: string }
  | { type: 'CRACK_ANSWER'; questionId: string; teamId: string; subject: CrackSubject; text: string }
  | { type: 'CRACK_CLOSE'; questionId: string }
  /** `subjects` is the tile's subjects in play order, so a call is never changed after its reveal. */
  | { type: 'CRACK_MARK'; questionId: string; subject: CrackSubject; teamId: string; correct: boolean; subjects: readonly CrackSubject[] }
  | { type: 'CRACK_REVEAL'; questionId: string; subjects: number }
  /** `position` is the ladder's subject index: it starts once every subject before it is revealed. `at` is the TV's clock. */
  | { type: 'CRACK_LADDER_START'; questionId: string; at: number; position: number }
  /** `step` is the sum the team solved (or missed); anything but its current sum is ignored. */
  | { type: 'CRACK_LADDER_CLIMB'; questionId: string; teamId: string; step: number }
  | { type: 'CRACK_LADDER_SLIP'; questionId: string; teamId: string; step: number }
  | { type: 'CRACK_LADDER_END'; questionId: string; subjects: number }
  /** A phone's answer for sum `step`: checked against the tile's sums, then a climb or a slip. */
  | { type: 'CRACK_LADDER_TRY'; questionId: string; teamId: string; step: number; text: string }
  | { type: 'SET_PICKER'; teamId: string }
  | { type: 'END_GAME' }
  | { type: 'RESUME_GAME' }
  | { type: 'RESET' }

const cleanName = (raw: string | undefined): string => (raw ?? '').trim().slice(0, MAX_TEAM_NAME_LENGTH)

const makeTeams = (names: readonly (string | undefined)[]): Team[] =>
  Array.from({ length: TEAM_COUNT }, (_, i) => ({
    id: `team-${i + 1}`,
    name: cleanName(names[i]) || DEFAULT_TEAM_NAMES[i],
    score: 0,
  }))

export function createInitialState(settings: GameSettings = DEFAULT_SETTINGS): GameState {
  return {
    phase: 'setup',
    teams: makeTeams([]),
    usedQuestionIds: [],
    activeQuestionId: null,
    history: [],
    settings,
    sledRuns: {},
    tensRuns: {},
    barsRuns: {},
    crackRuns: {},
    pickOffset: 0,
  }
}

function updateBars(state: GameState, questionId: string, update: (run: BarsProgress) => BarsProgress): GameState {
  const current = state.barsRuns[questionId] ?? EMPTY_BARS_PROGRESS
  const next = update(current)
  return next === current ? state : { ...state, barsRuns: { ...state.barsRuns, [questionId]: next } }
}

function updateTens(state: GameState, questionId: string, update: (run: TensProgress) => TensProgress): GameState {
  const current = state.tensRuns[questionId] ?? EMPTY_TENS_PROGRESS
  const next = update(current)
  return next === current ? state : { ...state, tensRuns: { ...state.tensRuns, [questionId]: next } }
}

function updateCrack(state: GameState, questionId: string, update: (run: CrackProgress) => CrackProgress): GameState {
  const current = state.crackRuns[questionId] ?? EMPTY_CRACK_PROGRESS
  const next = update(current)
  return next === current ? state : { ...state, crackRuns: { ...state.crackRuns, [questionId]: next } }
}

/** The first answer a team sends for a subject is the one that counts, and only while answering is open. */
const crackAnswer = (teamId: string, subject: CrackSubject, text: string) => (run: CrackProgress) => {
  const mine = run.answers[teamId] ?? {}
  if (!run.started || run.closed || text === '' || mine[subject] !== undefined) return run
  return { ...run, answers: { ...run.answers, [teamId]: { ...mine, [subject]: text } } }
}

const crackMark = (subject: CrackSubject, teamId: string, correct: boolean, subjects: readonly CrackSubject[]) => (run: CrackProgress) => {
  const key = markKey(subject, teamId)
  const stillHidden = subjects.indexOf(subject) >= run.revealed
  return run.closed && stillHidden && run.marks[key] !== correct ? { ...run, marks: { ...run.marks, [key]: correct } } : run
}

const climbing = (run: CrackProgress) => run.ladder.startedAt !== null && !run.ladder.over

/** Moves one climber, only while the ladder is on and only on the sum it's actually on. */
const moveClimber = (teamId: string, step: number, move: (c: LadderClimber) => LadderClimber) => (run: CrackProgress) => {
  const climber = run.ladder.climbers[teamId] ?? { step: 0, height: 0, slippedOn: null }
  if (!climbing(run) || climber.step !== step) return run
  const moved = move(climber)
  return moved === climber ? run : { ...run, ladder: { ...run.ladder, climbers: { ...run.ladder.climbers, [teamId]: moved } } }
}

const climbRung = (c: LadderClimber): LadderClimber => ({ ...c, step: c.step + 1, height: c.height + 1 })

/** The first miss on a sum costs a rung (never below the ground); more misses on it just keep you stuck. */
const slipRung = (c: LadderClimber): LadderClimber =>
  c.slippedOn === c.step ? c : { ...c, height: Math.max(0, c.height - 1), slippedOn: c.step }

function updateSled(state: GameState, questionId: string, update: (run: SledProgress) => SledProgress): GameState {
  const current = state.sledRuns[questionId] ?? EMPTY_SLED_PROGRESS
  const next = update(current)
  return next === current ? state : { ...state, sledRuns: { ...state.sledRuns, [questionId]: next } }
}

/** Records the current run's answers once the race has started. Runs close strictly in order, once each. */
const revealRun = (stage: number, answers: Readonly<Record<string, string>>) => (run: SledProgress) =>
  run.started && stage === run.stage && run.answers.length === stage ? { ...run, answers: [...run.answers, { ...answers }] } : run

const startRace = (run: SledProgress) => (run.started ? run : { ...run, started: true })

/** Accepts a revealed, unlisted answer as off-piste. */
/** The host judged an unlisted answer valid and gave it a trail (tapping again changes it). */
const rateAnswer = (stage: number, teamId: string, tier: TrailTier) => (run: SledProgress) => {
  const key = `${stage}:${teamId}`
  return stage < run.answers.length && run.ratings[key] !== tier ? { ...run, ratings: { ...run.ratings, [key]: tier } } : run
}

/** The host accepted a close-enough answer as the listed answer `text`. */
const correctAnswer = (stage: number, teamId: string, text: string) => (run: SledProgress) => {
  const key = `${stage}:${teamId}`
  return stage < run.answers.length && run.corrections[key] !== text ? { ...run, corrections: { ...run.corrections, [key]: text } } : run
}

const nextRun = (run: SledProgress) => (run.answers.length > run.stage ? { ...run, stage: run.stage + 1, shown: [] } : run)

/** Reveals one team's answer on the current run, after answering has closed. */
const showTeam = (teamId: string) => (run: SledProgress) =>
  run.answers.length > run.stage && !run.shown.includes(teamId) ? { ...run, shown: [...run.shown, teamId] } : run

const hasTeam = (state: GameState, teamId: string) => state.teams.some((t) => t.id === teamId)

const shiftScore = (teams: readonly Team[], teamId: string, delta: number): Team[] =>
  teams.map((t) => (t.id === teamId ? { ...t, score: t.score + delta } : t))

const markUsed = (used: readonly string[], questionId: string): string[] =>
  used.includes(questionId) ? [...used] : [...used, questionId]

function applyScore(state: GameState, event: ScoreEvent): GameState {
  return {
    ...state,
    teams: shiftScore(state.teams, event.teamId, event.delta),
    history: [...state.history, event],
  }
}

function award(state: GameState, teamId: string, questionId: string, value: number): GameState {
  if (!hasTeam(state, teamId)) return state
  const scored = applyScore(state, { kind: 'award', teamId, delta: value, questionId })
  return { ...scored, activeQuestionId: null, usedQuestionIds: markUsed(state.usedQuestionIds, questionId) }
}

function awardMany(state: GameState, questionId: string, awards: readonly { teamId: string; value: number }[]): GameState {
  const scored = awards
    .filter((a) => a.value > 0 && hasTeam(state, a.teamId))
    .reduce<GameState>(
      (acc, a) => applyScore(acc, { kind: 'award', teamId: a.teamId, delta: a.value, questionId, group: questionId }),
      state,
    )
  return { ...scored, activeQuestionId: null, usedQuestionIds: markUsed(state.usedQuestionIds, questionId) }
}

/** How many trailing history events the next undo removes: a whole group, or just one event. */
function undoCount(history: readonly ScoreEvent[]): number {
  const last = history.at(-1)
  if (!last?.group) return 1
  const firstOutside = history.findLastIndex((e) => e.group !== last.group)
  return history.length - 1 - firstOutside
}

function penalize(state: GameState, teamId: string, questionId: string, value: number): GameState {
  if (!state.settings.wrongAnswersLosePoints || !hasTeam(state, teamId)) return state
  return applyScore(state, { kind: 'penalty', teamId, delta: -value, questionId })
}

function undo(state: GameState): GameState {
  if (state.history.length === 0) return state
  const count = undoCount(state.history)
  const undone = state.history.slice(-count)
  const closesTile = (e: ScoreEvent) => (e.kind === 'award' || e.kind === 'nobody') && e.questionId !== null
  const reopened = new Set(undone.filter(closesTile).map((e) => e.questionId))
  return {
    ...state,
    phase: state.phase === 'finished' ? 'playing' : state.phase,
    teams: undone.reduce<Team[]>((teams, e) => shiftScore(teams, e.teamId, -e.delta), [...state.teams]),
    history: state.history.slice(0, -count),
    usedQuestionIds: state.usedQuestionIds.filter((id) => !reopened.has(id)),
  }
}

function rename(state: GameState, teamId: string, rawName: string): GameState {
  const name = cleanName(rawName)
  if (!name || !hasTeam(state, teamId)) return state
  return { ...state, teams: state.teams.map((t) => (t.id === teamId ? { ...t, name } : t)) }
}

/** Bar for Bar reopened before anyone has been scored starts over on its rules slide. */
function freshBarsIfUnplayed(runs: GameState['barsRuns'], questionId: string): GameState['barsRuns'] {
  const run = runs[questionId]
  if (!run || run.results.length > 0) return runs
  return Object.fromEntries(Object.entries(runs).filter(([id]) => id !== questionId))
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'START_GAME':
      return { ...createInitialState(state.settings), phase: 'playing', teams: makeTeams(action.teamNames) }
    case 'OPEN_QUESTION':
      return state.usedQuestionIds.includes(action.questionId)
        ? state
        : { ...state, activeQuestionId: action.questionId, barsRuns: freshBarsIfUnplayed(state.barsRuns, action.questionId) }
    case 'CANCEL_QUESTION':
      return { ...state, activeQuestionId: null }
    case 'COMPLETE_QUESTION':
      if (state.activeQuestionId === null) return state
      return {
        ...state,
        activeQuestionId: null,
        usedQuestionIds: markUsed(state.usedQuestionIds, state.activeQuestionId),
        // Recorded so a mis-tapped "nobody got it" can be undone.
        history: [...state.history, { kind: 'nobody', teamId: '', delta: 0, questionId: state.activeQuestionId }],
      }
    case 'AWARD':
      return award(state, action.teamId, action.questionId, action.value)
    case 'AWARD_MANY':
      return awardMany(state, action.questionId, action.awards)
    case 'PENALIZE':
      return penalize(state, action.teamId, action.questionId, action.value)
    case 'ADJUST_SCORE':
      if (action.delta === 0 || !hasTeam(state, action.teamId)) return state
      return applyScore(state, { kind: 'adjust', teamId: action.teamId, delta: action.delta, questionId: null })
    case 'UNDO':
      return undo(state)
    case 'RENAME_TEAM':
      return rename(state, action.teamId, action.name)
    case 'UPDATE_SETTINGS':
      return { ...state, settings: { ...state.settings, ...action.settings } }
    case 'SLED_REVEAL':
      return updateSled(state, action.questionId, revealRun(action.stage, action.answers))
    case 'SLED_RATE':
      return updateSled(state, action.questionId, rateAnswer(action.stage, action.teamId, action.tier))
    case 'SLED_CORRECT':
      return updateSled(state, action.questionId, correctAnswer(action.stage, action.teamId, action.text))
    case 'SLED_NEXT':
      return updateSled(state, action.questionId, nextRun)
    case 'BARS_START':
      return updateBars(state, action.questionId, (run) => (run.started ? run : { ...run, started: true }))
    case 'BARS_LYRICS':
      return updateBars(state, action.questionId, (run) =>
        run.started && run.lyricsShown !== action.shown ? { ...run, lyricsShown: action.shown } : run,
      )
    case 'BARS_RESULT':
      // `turns` is how many turns the round has, so a result is never recorded past the last one.
      return updateBars(state, action.questionId, (run) =>
        run.started && run.results.length < action.turns
          ? { ...run, results: [...run.results, action.correct], lyricsShown: false }
          : run,
      )
    case 'BARS_PICK':
      // The wheel only picks for the turn being played, and only once.
      return updateBars(state, action.questionId, (run) =>
        run.started && action.turn === run.results.length && (run.picks[action.turn] ?? null) === null
          ? {
              ...run,
              picks: Array.from({ length: Math.max(run.picks.length, action.turn + 1) }, (_, i) =>
                i === action.turn ? action.song : (run.picks[i] ?? null),
              ),
            }
          : run,
      )
    case 'BARS_RESET':
      // Wipes the tile's progress so it opens on the rules slide again (for rehearsals and do-overs).
      return { ...state, barsRuns: Object.fromEntries(Object.entries(state.barsRuns).filter(([id]) => id !== action.questionId)) }
    case 'BARS_BONUS':
      return updateBars(state, action.questionId, (run) => (run.started ? { ...run, bonus: applyBonusStep(run.bonus, action.step) } : run))
    case 'BARS_BACK':
      // Back undoes the bonus first (latest decision first), then the round turns.
      return updateBars(state, action.questionId, (run) => {
        const bonus = undoBonusStep(run.bonus)
        if (bonus) return { ...run, bonus }
        if (run.results.length === 0) return run
        const results = run.results.slice(0, -1)
        // The turn being redone keeps its song; any later turn's pick is cleared so it spins fresh.
        return { ...run, results, picks: run.picks.slice(0, results.length + 1), lyricsShown: false }
      })
    case 'TENS_START':
      return updateTens(state, action.questionId, (run) => (run.started ? run : { ...run, started: true }))
    case 'TENS_END':
      return updateTens(state, action.questionId, (run) => (run.started && !run.ended ? { ...run, ended: true } : run))
    case 'TENS_GUESS': {
      const text = action.text.trim()
      if (!hasTeam(state, action.teamId) || text === '') return state
      // Guesses are only recorded while the round is open; the rules are applied when replaying them.
      return updateTens(state, action.questionId, (run) =>
        run.started && !run.ended ? { ...run, guesses: [...run.guesses, { teamId: action.teamId, text }] } : run,
      )
    }
    case 'SLED_START':
      return updateSled(state, action.questionId, startRace)
    case 'SLED_SHOW':
      if (!hasTeam(state, action.teamId)) return state
      return updateSled(state, action.questionId, showTeam(action.teamId))
    case 'CRACK_START':
      return updateCrack(state, action.questionId, (run) => (run.started ? run : { ...run, started: true }))
    case 'CRACK_ANSWER':
      if (!hasTeam(state, action.teamId)) return state
      return updateCrack(state, action.questionId, crackAnswer(action.teamId, action.subject, action.text.trim()))
    case 'CRACK_CLOSE':
      return updateCrack(state, action.questionId, (run) => (run.started && !run.closed ? { ...run, closed: true } : run))
    case 'CRACK_MARK':
      if (!hasTeam(state, action.teamId)) return state
      return updateCrack(state, action.questionId, crackMark(action.subject, action.teamId, action.correct, action.subjects))
    case 'CRACK_REVEAL':
      return updateCrack(state, action.questionId, (run) =>
        run.closed && run.revealed < action.subjects ? { ...run, revealed: run.revealed + 1 } : run,
      )
    case 'CRACK_LADDER_START':
      return updateCrack(state, action.questionId, (run) =>
        run.closed && run.revealed === action.position && run.ladder.startedAt === null
          ? { ...run, ladder: { ...run.ladder, startedAt: action.at } }
          : run,
      )
    case 'CRACK_LADDER_CLIMB':
      if (!hasTeam(state, action.teamId)) return state
      return updateCrack(state, action.questionId, moveClimber(action.teamId, action.step, climbRung))
    case 'CRACK_LADDER_SLIP':
      if (!hasTeam(state, action.teamId)) return state
      return updateCrack(state, action.questionId, moveClimber(action.teamId, action.step, slipRung))
    case 'CRACK_LADDER_TRY': {
      if (!hasTeam(state, action.teamId)) return state
      const move = checkRaceAnswer(action.questionId, action.step, action.text) ? climbRung : slipRung
      return updateCrack(state, action.questionId, moveClimber(action.teamId, action.step, move))
    }
    case 'CRACK_LADDER_END':
      // Time's up: the ladder is settled and revealed with everything else.
      return updateCrack(state, action.questionId, (run) =>
        climbing(run) ? { ...run, ladder: { ...run.ladder, over: true }, revealed: action.subjects } : run,
      )
    case 'SET_PICKER': {
      const index = state.teams.findIndex((t) => t.id === action.teamId)
      if (index < 0) return state
      const n = state.teams.length
      return { ...state, pickOffset: (((index - state.usedQuestionIds.length) % n) + n) % n }
    }
    case 'END_GAME':
      return { ...state, phase: 'finished', activeQuestionId: null }
    case 'RESUME_GAME':
      return state.phase === 'finished' ? { ...state, phase: 'playing' } : state
    case 'RESET':
      return { ...createInitialState(state.settings), teams: makeTeams(state.teams.map((t) => t.name)) }
  }
}
