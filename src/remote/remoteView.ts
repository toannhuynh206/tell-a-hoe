import { scoreSubmissions } from '../game/answers'
import { answerOrder, barsProgressOf, bonusQuestions, crackProgressOf, findQuestion, mainBoard, pickerId, showCrackRules, sledProgressOf, tensProgressOf } from '../game/selectors'
import { tensEntries, tensStatus } from '../game/tens'
import { barsAwards, barsStatus } from '../game/bars'
import type { BonusStatus } from '../game/barsBonus'
import { allowKey, nextToShow, sledAwards, sledStage, sledStandings, TIERS } from '../game/sled'
import type { BarsQuestion, Board, CrackQuestion, EventQuestion, GameState, Question, SledQuestion, TensQuestion } from '../game/types'
import { crackStatus, SUBJECT_INFO } from '../game/crack'
import { currentAnswerer, type LiveRound } from '../party/liveRound'
import type { RemoteView } from '../shared/protocol'
import type { TimerStatus, VideoStatus } from './commandBus'
import { parseYouTube } from '../game/youtube'

type RemoteQuestion = NonNullable<RemoteView['question']>

function hostNotes(question: Exclude<Question, SledQuestion | EventQuestion | TensQuestion | BarsQuestion | CrackQuestion>): string[] {
  if (question.kind === 'spelling') return [`Definition: ${question.definition}`, `Sentence: ${question.sentence}`]
  if (question.kind === 'fermi' && question.napkin?.length) return [`Napkin math: ${question.napkin.join(' → ')}`]
  return []
}

function plainQuestion(
  state: GameState,
  category: string,
  question: Exclude<Question, SledQuestion | EventQuestion | TensQuestion | BarsQuestion | CrackQuestion>,
  round: LiveRound,
  timer: TimerStatus | null,
): RemoteQuestion {
  const inTurn = question.kind !== 'fermi'
  const order = inTurn ? answerOrder(state) : []
  const awards =
    question.kind === 'fermi' && round.revealed
      ? Object.entries(scoreSubmissions(question, round.submissions))
          .filter(([, v]) => v.points > 0)
          .map(([teamId, v]) => ({ teamId, value: v.points }))
      : []
  return {
    id: question.id,
    kind: question.kind,
    category,
    value: question.value,
    // For spelling this is the word itself: the remote is the host's answer card.
    prompt: question.prompt,
    answer: question.answer,
    notes: hostNotes(question),
    revealed: round.revealed,
    answerOrder: order,
    answering: round.revealed ? null : currentAnswerer(order, round.missed),
    missed: [...round.missed],
    submissions: { ...round.submissions },
    timer,
    autoAwards: awards,
    tens: null,
    crack: null,
    bars: null,
    sled: null,
  }
}

function sledQuestion(
  state: GameState,
  category: string,
  question: SledQuestion,
  round: LiveRound,
  timer: TimerStatus | null,
): RemoteQuestion {
  const progress = sledProgressOf(state, question.id)
  const teamIds = state.teams.map((t) => t.id)
  const { index, finished, revealed, intro } = sledStage(question, progress)
  const run = question.runs[index]
  const standings = sledStandings(question, progress, teamIds)
  return {
    id: question.id,
    kind: 'sled',
    category,
    value: question.value,
    prompt: intro ? question.title : finished ? 'Final standings' : run.prompt,
    answer: finished ? standings.map((s) => `${s.points} pts`).join(' / ') : `Race on ${run.mountain}`,
    notes: [],
    revealed,
    answerOrder: [],
    answering: null,
    missed: [],
    submissions: { ...(revealed && !finished ? progress.answers[index] : round.submissions) },
    timer,
    autoAwards: finished ? sledAwards(question, progress, teamIds) : [],
    tens: null,
    crack: null,
    bars: null,
    sled: {
      run: index + 1,
      runs: question.runs.length,
      intro,
      finished,
      rateable:
        revealed && !finished
          ? standings.flatMap((s) => {
              const result = s.results[index]
              const rating = progress.ratings[allowKey(index, s.teamId)] ?? null
              if (!result || (result.outcome !== 'wipeout' && rating === null)) return []
              return [{ teamId: s.teamId, typed: progress.answers[index]?.[s.teamId] ?? '', tier: rating }]
            })
          : [],
      suggestions:
        revealed && !finished
          ? standings.flatMap((s) => {
              const suggestion = s.results[index]?.suggestion
              if (!suggestion) return []
              const { label, points } = TIERS[suggestion.tier]
              return [{ teamId: s.teamId, typed: progress.answers[index]?.[s.teamId] ?? '', text: suggestion.text, label, points }]
            })
          : [],
      shown: [...progress.shown],
      nextToShow: nextToShow(question, progress, teamIds),
    },
  }
}

/** Daily Tens for the host: the full list, every team's answers and misses, and the winner. */
function tensQuestion(state: GameState, category: string, question: TensQuestion): RemoteQuestion {
  const progress = tensProgressOf(state, question.id)
  const status = tensStatus(question, progress, state.teams.map((t) => t.id))
  const list = tensEntries(question).map((e) => e.text)
  return {
    id: question.id,
    kind: 'tens',
    category,
    value: question.value,
    prompt: question.prompt,
    answer: list.map((text, i) => `${i + 1}. ${text}`).join('  '),
    notes: [],
    revealed: status.over,
    answerOrder: [],
    answering: null,
    missed: [],
    submissions: {},
    timer: null,
    autoAwards: status.winners.map((teamId) => ({ teamId, value: question.value })),
    tens: {
      started: progress.started,
      over: status.over,
      winners: [...status.winners],
      list,
      teams: Object.fromEntries(
        status.teams.map((t) => [t.teamId, { found: [...t.found], livesLeft: t.livesLeft, misses: [...t.misses], finished: t.finished, out: t.out }]),
      ),
    },
    crack: null,
    bars: null,
    sled: null,
  }
}

/** Bar for Bar for the host: the song to play, where to pause, the lyrics to check, and scores. */
function remoteBonus(
  question: BarsQuestion,
  bonus: BonusStatus,
  picker: string,
): NonNullable<NonNullable<RemoteQuestion['bars']>['bonus']> {
  const songs = bonus.category !== null ? (question.bonus?.categories[bonus.category]?.songs ?? []) : []
  return {
    stage: bonus.stage,
    title: bonus.title,
    // The picker goes first: they usually win a tie.
    tied: [...bonus.tied].sort((a, b) => Number(b === picker) - Number(a === picker)),
    picker,
    teamId: bonus.teamId,
    stake: bonus.stake,
    categories: [...bonus.categories],
    category: bonus.categoryName,
    choices: bonus.stage === 'spin' ? bonus.remaining.map((song) => ({ song, title: songs[song].title, artist: songs[song].artist })) : [],
    song: bonus.song
      ? { title: bonus.song.title, artist: bonus.song.artist, hasVideo: Boolean(bonus.song.youtube && parseYouTube(bonus.song.youtube)) }
      : null,
    gamble: bonus.gamble,
    result: bonus.result,
  }
}

function barsQuestion(state: GameState, category: string, question: BarsQuestion, video: VideoStatus | null): RemoteQuestion {
  const progress = barsProgressOf(state, question.id)
  const teamIds = state.teams.map((t) => t.id)
  const status = barsStatus(question, progress, teamIds)
  const turn = status.current
  return {
    id: question.id,
    kind: 'bars',
    category,
    value: question.value,
    prompt: question.title,
    answer: turn?.song ? turn.song.lyrics.join(' / ') : '',
    notes: [],
    revealed: status.finished,
    answerOrder: [],
    answering: null,
    missed: [],
    submissions: {},
    timer: null,
    autoAwards: status.finished ? barsAwards(question, progress, teamIds) : [],
    tens: null,
    crack: null,
    bars: {
      started: progress.started,
      finished: status.finished,
      lyricsShown: progress.lyricsShown,
      canGoBack: progress.results.length > 0 || Object.values(progress.bonus).some((v) => v !== null),
      turn: turn
        ? {
            level: turn.level + 1,
            levels: question.levels.length,
            levelName: turn.levelName,
            needsSpin: turn.needsSpin,
            choices: turn.needsSpin
              ? turn.remaining.map((song) => {
                  const { title, artist } = question.levels[turn.level].songs[song]
                  return { song, title, artist }
                })
              : [],
            points: turn.points,
            teamId: turn.teamId,
            title: turn.song?.title ?? '',
            artist: turn.song?.artist ?? '',
            cue: turn.song?.cue ?? '',
            lyrics: [...(turn.song?.lyrics ?? [])],
            hasVideo: Boolean(turn.song?.youtube && parseYouTube(turn.song.youtube)),
            video: turn.song?.youtube ? video : null,
          }
        : null,
      totals: { ...status.totals },
      bonus: question.bonus ? remoteBonus(question, status.bonus, pickerId(state)) : null,
      bonusVideo: status.bonus.stage === 'sing' && status.bonus.song?.youtube ? video : null,
    },
    sled: null,
  }
}

/** Trivia Crack for the host: every question, its answer, each team's answer, and the calls so far. */
function crackQuestion(state: GameState, category: string, question: CrackQuestion, timer: TimerStatus | null): RemoteQuestion {
  const progress = crackProgressOf(state, question.id)
  const order = answerOrder(state)
  const status = crackStatus(question, progress, order)
  return {
    id: question.id,
    kind: 'crack',
    category,
    value: question.value,
    prompt: question.title,
    answer: question.questions.map((q) => `${SUBJECT_INFO[q.subject].label}: ${q.answer}`).join('  '),
    notes: [],
    revealed: status.stage === 'done',
    answerOrder: order,
    answering: null,
    missed: [],
    submissions: {},
    // Only the Math Ladder has a clock.
    timer: status.stage === 'ladder' ? timer : null,
    autoAwards: status.stage === 'done' ? [...status.awards] : [],
    tens: null,
    crack: {
      stage: status.stage,
      intro: showCrackRules(state, question.id),
      piece: status.piece,
      locked: [...status.locked],
      next: status.next,
      canReveal: status.canReveal,
      ladder: status.ladder
        ? {
            state: status.ladder.state,
            seconds: status.ladder.seconds,
            points: status.ladder.points,
            heights: { ...status.ladder.heights },
            stuck: [...status.ladder.stuck],
          }
        : null,
      totals: { ...status.totals },
      rounds: status.rounds.map((r) => ({
        subject: r.subject,
        label: SUBJECT_INFO[r.subject].label,
        aloud: Boolean(r.aloud),
        prompt: r.prompt,
        answer: r.note ? `${r.answer}. ${r.note}` : r.answer,
        answers: Object.fromEntries(order.map((teamId) => [teamId, progress.answers[teamId]?.[r.subject] ?? ''])),
        marks: { ...r.marks },
        points: r.points,
        ladder: Boolean(r.ladder),
        winners: [...r.winners],
        winner: r.winner,
        decided: r.decided,
        revealed: r.revealed,
      })),
    },
    bars: null,
    sled: null,
  }
}

/** A game played off-screen: the host reads the rules out and taps the winning team. */
function eventQuestion(category: string, question: EventQuestion): RemoteQuestion {
  return {
    id: question.id,
    kind: 'event',
    category,
    value: question.value,
    prompt: question.title,
    answer: question.tagline,
    notes: [...question.rules],
    revealed: false,
    answerOrder: [],
    answering: null,
    missed: [],
    submissions: {},
    timer: null,
    autoAwards: [],
    tens: null,
    crack: null,
    bars: null,
    sled: null,
  }
}

/** Everything the host's remote needs, answers included. Only ever sent to the host remote. */
export function buildRemoteView(
  state: GameState,
  board: Board,
  round: LiveRound,
  timer: TimerStatus | null,
  tvAudioReady = true,
  video: VideoStatus | null = null,
): RemoteView {
  const located = state.phase === 'playing' ? findQuestion(board, state.activeQuestionId) : null
  return {
    phase: state.phase,
    teams: state.teams.map(({ id, name, score }) => ({ id, name, score })),
    pickerId: state.phase === 'playing' ? pickerId(state) : null,
    soundOn: state.settings.soundOn,
    tvSoundBlocked: state.settings.soundOn && !tvAudioReady,
    canUndo: state.history.length > 0,
    bonus: bonusQuestions(board).map(({ category, question }) => ({
      id: question.id,
      category: category.title,
      value: question.value,
      used: state.usedQuestionIds.includes(question.id),
    })),
    board: mainBoard(board).categories.map((c) => ({
      title: c.title,
      tiles: c.questions.map((q) => ({ id: q.id, value: q.value, used: state.usedQuestionIds.includes(q.id) })),
    })),
    question: located
      ? located.question.kind === 'sled'
        ? sledQuestion(state, located.category.title, located.question, round, timer)
        : located.question.kind === 'event'
          ? eventQuestion(located.category.title, located.question)
          : located.question.kind === 'tens'
            ? tensQuestion(state, located.category.title, located.question)
            : located.question.kind === 'bars'
              ? barsQuestion(state, located.category.title, located.question, video)
              : located.question.kind === 'crack'
                ? crackQuestion(state, located.category.title, located.question, timer)
          : plainQuestion(state, located.category.title, located.question, round, timer)
      : null,
  }
}
