import { scoreSubmissions } from '../game/answers'
import { maskWord } from '../game/mask'
import { answerOrder, barsProgressOf, crackProgressOf, findQuestion, pickerId, showCrackRules, sledProgressOf, tensProgressOf } from '../game/selectors'
import { barsStatus } from '../game/bars'
import { tensEntries, tensStatus, wordBank } from '../game/tens'
import { describeRun, sledAwards, sledLiveId, sledStage, sledStandings } from '../game/sled'
import type { BarsQuestion, Board, Category, CrackQuestion, EventQuestion, GameState, Question, SledQuestion, TensQuestion } from '../game/types'
import { crackStatus, SUBJECT_INFO } from '../game/crack'
import type { InputMode, PublicQuestion, PublicView } from '../shared/protocol'
import { currentAnswerer, roundFor, type LiveRound } from './liveRound'

type PlainQuestion = Exclude<Question, SledQuestion | EventQuestion | TensQuestion | BarsQuestion | CrackQuestion>

/** Fermi: every team types an estimate. Everything else: teams answer out loud, in turn. */
const INPUT_MODES: Readonly<Record<PlainQuestion['kind'], InputMode>> = {
  standard: 'none',
  fermi: 'number',
  spelling: 'none',
}

function clues(question: PlainQuestion): string[] {
  switch (question.kind) {
    case 'spelling':
      return [question.definition, question.sentence].map((clue) => maskWord(clue, question.prompt))
    case 'fermi':
    case 'standard':
      return []
  }
}

const submittedTeams = (submissions: Readonly<Record<string, string>>) =>
  Object.entries(submissions)
    .filter(([, text]) => text.trim() !== '')
    .map(([teamId]) => teamId)

function publicQuestion(state: GameState, category: Category, question: PlainQuestion, round: LiveRound): PublicQuestion {
  const { revealed } = round
  const order = INPUT_MODES[question.kind] === 'none' ? answerOrder(state) : []
  return {
    id: question.id,
    kind: question.kind,
    category: category.title,
    value: question.value,
    // The spelling word is the answer; it must never reach phones before the reveal.
    prompt: question.kind === 'spelling' ? null : question.prompt,
    clues: clues(question),
    unit: question.kind === 'fermi' ? (question.unit ?? null) : null,
    inputMode: INPUT_MODES[question.kind],
    revealed,
    answer: revealed ? (question.kind === 'spelling' ? question.prompt : question.answer) : null,
    answerOrder: order,
    answering: revealed ? null : currentAnswerer(order, round.missed),
    missed: [...round.missed],
    submitted: submittedTeams(round.submissions),
    verdicts: revealed && question.kind === 'fermi' ? { ...scoreSubmissions(question, round.submissions) } : null,
    explanation: revealed && question.kind === 'fermi' ? [...(question.napkin ?? [])] : [],
    tens: null,
    crack: null,
    sled: null,
  }
}

function publicSled(state: GameState, category: Category, question: SledQuestion, round: LiveRound): PublicQuestion {
  const progress = sledProgressOf(state, question.id)
  const teamIds = state.teams.map((t) => t.id)
  const { index, finished, revealed, intro } = sledStage(question, progress)
  const run = question.runs[index]
  const standings = sledStandings(question, progress, teamIds)
  const recorded = progress.answers[index]

  // Awards are decided across all teams (the furthest wins), then looked up per team.
  const awards = finished ? sledAwards(question, progress, teamIds) : []
  const verdicts = finished
    ? Object.fromEntries(
        standings.map((s) => {
          const points = awards.find((a) => a.teamId === s.teamId)?.value ?? 0
          return [s.teamId, { correct: points > 0, points, detail: `${s.points} race points` }]
        }),
      )
    : revealed
      ? // Only answers the host has revealed so far; the rest stay secret, even from their own team.
        Object.fromEntries(
          standings.flatMap((s) => {
            const result = s.results[index]
            if (!result || result.outcome === 'hidden') return []
            return [[s.teamId, { correct: result.outcome === 'run', points: 0, detail: describeRun(result) }]]
          }),
        )
      : null

  return {
    id: sledLiveId(question, progress),
    kind: 'sled',
    category: category.title,
    value: question.value,
    // On the intro screen the host is explaining the game; the first question isn't shown yet.
    prompt: intro ? question.title : finished ? 'Final standings' : run.prompt,
    // Phones stay simple: the question, the answer box, then their own result and points.
    clues: [],
    unit: null,
    inputMode: intro ? 'none' : 'text',
    revealed,
    // The rarest answers are shown on the TV only, so phones aren't cluttered with them.
    answer: null,
    answerOrder: [],
    answering: null,
    missed: [],
    submitted: recorded ? submittedTeams(recorded) : submittedTeams(round.submissions),
    verdicts,
    explanation: [],
    tens: null,
    crack: null,
    sled: {
      run: index + 1,
      runs: question.runs.length,
      intro,
      mountain: run.mountain,
      points: Object.fromEntries(standings.map((s) => [s.teamId, s.points])),
      finished,
    },
  }
}

/** Daily Tens: every team's progress. The server blanks other teams' answers before each phone sees it. */
function publicTens(state: GameState, category: Category, question: TensQuestion): PublicQuestion {
  const progress = tensProgressOf(state, question.id)
  const teamIds = state.teams.map((t) => t.id)
  const status = tensStatus(question, progress, teamIds)
  const entries = tensEntries(question)
  return {
    id: question.id,
    kind: 'tens',
    category: category.title,
    value: question.value,
    prompt: question.prompt,
    clues: [],
    unit: null,
    inputMode: progress.started && !status.over ? 'text' : 'none',
    revealed: status.over,
    answer: null,
    answerOrder: [],
    answering: null,
    missed: [],
    submitted: [],
    verdicts: null,
    explanation: [],
    crack: null,
    tens: {
      started: progress.started,
      size: entries.length,
      lives: question.lives,
      wordBank: wordBank(question),
      teams: Object.fromEntries(
        status.teams.map((t) => [
          t.teamId,
          {
            found: t.found.map((rank) => ({ rank, text: entries[rank - 1].text })),
            livesLeft: t.livesLeft,
            finished: t.finished,
            out: t.out,
          },
        ]),
      ),
      over: status.over,
      winners: [...status.winners],
      list: status.over ? entries.map((e) => e.text) : null,
    },
    sled: null,
  }
}

/** Bar for Bar: phones only follow along (whose rep is up, and the scores). No lyrics. */
function publicBars(state: GameState, category: Category, question: BarsQuestion): PublicQuestion {
  const progress = barsProgressOf(state, question.id)
  const status = barsStatus(question, progress, state.teams.map((t) => t.id))
  const name = (id: string) => state.teams.find((t) => t.id === id)?.name ?? id
  const scores = state.teams.map((t) => `${t.name}: ${status.totals[t.id]} pts`)
  const { bonus } = status
  const bonusLine: Partial<Record<typeof bonus.stage, string>> = {
    team: `Tie for the lead at ${bonus.stake}! The host picks who gambles.`,
    offer: `${name(bonus.teamId ?? '')} leads with ${bonus.stake}: double or nothing?`,
    category: `${name(bonus.teamId ?? '')} is gambling ${bonus.stake} and picking a category.`,
    spin: `${name(bonus.teamId ?? '')} is going for ${bonus.stake * 2}: ${bonus.categoryName ?? ''}`,
    sing: `${name(bonus.teamId ?? '')} is going for ${bonus.stake * 2}: ${bonus.categoryName ?? ''}`,
  }
  const clues = !progress.started
    ? ['Each team sends one representative to finish the song.']
    : status.current
      ? [`${status.current.levelName} for ${status.current.points}: ${name(status.current.teamId)}'s rep is up.`, ...scores]
      : bonusLine[bonus.stage]
        ? [bonusLine[bonus.stage] as string, ...scores]
        : scores
  return {
    id: question.id,
    kind: 'bars',
    category: category.title,
    value: question.value,
    prompt: question.title,
    clues,
    unit: null,
    inputMode: 'none',
    revealed: status.finished,
    answer: null,
    answerOrder: [],
    answering: null,
    missed: [],
    submitted: [],
    verdicts: null,
    explanation: [],
    tens: null,
    crack: null,
    sled: null,
  }
}

/** Trivia Crack: the questions appear when the host starts, and each answer and winner as it's revealed. */
function publicCrack(state: GameState, category: Category, question: CrackQuestion): PublicQuestion {
  const progress = crackProgressOf(state, question.id)
  const status = crackStatus(question, progress, answerOrder(state))
  return {
    id: question.id,
    kind: 'crack',
    category: category.title,
    value: question.value,
    prompt: question.title,
    clues: [],
    unit: null,
    inputMode: status.stage === 'answering' ? 'text' : 'none',
    revealed: status.stage === 'done',
    answer: null,
    answerOrder: answerOrder(state),
    answering: null,
    missed: [],
    submitted: [...status.locked],
    verdicts: null,
    explanation: [],
    tens: null,
    crack: {
      stage: status.stage,
      intro: showCrackRules(state, question.id),
      piece: status.piece,
      subjects: status.rounds.map((r) => ({
        subject: r.subject,
        label: SUBJECT_INFO[r.subject].label,
        aloud: Boolean(r.aloud),
        prompt: progress.started ? r.prompt : null,
        answer: r.revealed ? r.answer : null,
        winner: r.revealed ? r.winner : null,
        winners: r.revealed ? [...r.winners] : [],
        points: r.points,
        ladder: Boolean(r.ladder),
        revealed: r.revealed,
      })),
      ladder: status.ladder
        ? {
            state: status.ladder.state,
            seconds: status.ladder.seconds,
            points: status.ladder.points,
            heights: { ...status.ladder.heights },
            steps: { ...status.ladder.steps },
            stuck: [...status.ladder.stuck],
          }
        : null,
      locked: [...status.locked],
      totals: { ...status.totals },
    },
    sled: null,
  }
}

/** A game played off-screen: phones just show the title and rules. */
function publicEvent(category: Category, question: EventQuestion): PublicQuestion {
  return {
    id: question.id,
    kind: 'event',
    category: category.title,
    value: question.value,
    prompt: question.title,
    clues: [question.tagline, ...question.rules].filter((line) => line !== ''),
    unit: null,
    inputMode: 'none',
    revealed: false,
    answer: null,
    answerOrder: [],
    answering: null,
    missed: [],
    submitted: [],
    verdicts: null,
    explanation: [],
    tens: null,
    crack: null,
    sled: null,
  }
}

/** What phones are allowed to see right now. Keeps answers and other teams' guesses hidden until the reveal. */
export function buildPublicView(state: GameState, board: Board, round: LiveRound): PublicView {
  const located = state.phase === 'playing' ? findQuestion(board, state.activeQuestionId) : null
  const teams = state.teams.map(({ id, name, score }) => ({ id, name, score }))
  const picker = state.phase === 'playing' ? pickerId(state) : null
  if (!located) return { phase: state.phase, teams, pickerId: picker, question: null }

  const { category, question } = located
  return {
    phase: state.phase,
    teams,
    pickerId: picker,
    question:
      question.kind === 'sled'
        ? publicSled(state, category, question, roundFor(round, sledLiveId(question, sledProgressOf(state, question.id))))
        : question.kind === 'event'
          ? publicEvent(category, question)
          : question.kind === 'tens'
            ? publicTens(state, category, question)
            : question.kind === 'bars'
              ? publicBars(state, category, question)
              : question.kind === 'crack'
                ? publicCrack(state, category, question)
          : publicQuestion(state, category, question, roundFor(round, question.id)),
  }
}
