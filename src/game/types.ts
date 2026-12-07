/** How a question is played. Each kind gets its own controls in the question view. */
export type QuestionKind = 'standard' | 'fermi' | 'spelling' | 'sled' | 'event' | 'tens' | 'bars' | 'crack'

export interface BaseQuestion {
  readonly id: string
  readonly value: number
  readonly prompt: string
  readonly answer: string
}

export interface StandardQuestion extends BaseQuestion {
  readonly kind: 'standard'
}

/** Estimation question: the closest guess (by order of magnitude) wins. */
export interface FermiQuestion extends BaseQuestion {
  readonly kind: 'fermi'
  readonly numericAnswer: number
  readonly unit?: string
  /** "Napkin math": the steps to estimate the answer, shown after the reveal. */
  readonly napkin?: readonly string[]
}

/** The prompt is the word itself; it's read aloud rather than shown. */
export interface SpellingQuestion extends BaseQuestion {
  readonly kind: 'spelling'
  readonly definition: string
  readonly sentence: string
}

/** Ski-trail difficulty used to rate answers, from the most common answers to the rarest. */
export type TrailTier = 'bunny' | 'green' | 'blue' | 'black' | 'doubleBlack'

/** An accepted answer: a single string, or a list whose first entry is shown and the rest are aliases. */
export type SledAnswer = string | readonly [string, ...string[]]

/** One prompt in a Sled Run, with its accepted answers sorted onto trails by how rare they are. */
export interface SledRun {
  /** The real mountain this race is on, e.g. "the Matterhorn". */
  readonly mountain: string
  readonly prompt: string
  readonly answers: Partial<Readonly<Record<TrailTier, readonly SledAnswer[]>>>
}

/** Krillion-style round on a ski mountain: several prompts, rarer answers send your sled further. */
export interface SledQuestion {
  readonly id: string
  readonly kind: 'sled'
  readonly value: number
  readonly title: string
  readonly runs: readonly SledRun[]
}

/** A game played away from the screen (e.g. on a console). The TV shows the title and rules; the host picks the winner. */
export interface EventQuestion {
  readonly id: string
  readonly kind: 'event'
  readonly value: number
  readonly title: string
  readonly tagline: string
  readonly rules: readonly string[]
}

/**
 * Daily Tens: every team races to name all ten items on a ranked list, typed on the captain's
 * phone. Wrong guesses cost a life; first team to find all ten wins.
 */
export interface TensQuestion {
  readonly id: string
  readonly kind: 'tens'
  readonly value: number
  readonly title: string
  /** The list's name, e.g. "Most Popular Cocktails". */
  readonly prompt: string
  /** Ranked 1 to 10. A nested list is one answer plus aliases: ['Moscow Mule', 'Mule']. */
  readonly answers: readonly SledAnswer[]
  /** Wrong options mixed into the phone's picker with the answers. */
  readonly decoys: readonly string[]
  /** The pick shown on the how-to-play phone before the round (best a well-known decoy). */
  readonly example?: string
  readonly lives: number
}

export interface BarsSong {
  readonly title: string
  readonly artist: string
  /** The last line they hear before you pause, so you know where to stop. Optional with a video. */
  readonly cue: string
  /** What the representative has to sing next, shown on the TV. Optional when a lyric video is set. */
  readonly lyrics: readonly string[]
  /** A YouTube link (lyric or karaoke video) that plays on the TV, controlled from the remote. */
  readonly youtube?: string
}

export interface BarsLevel {
  /** e.g. "Christmas Songs". */
  readonly name?: string
  readonly points: number
  /** The pool for this level. The wheel picks one for each rep; songs aren't assigned to teams. */
  readonly songs: readonly BarsSong[]
}

/** A bonus category the leading team can choose, e.g. "Popular Country". */
export interface BarsBonusCategory {
  readonly name: string
  /** Its songs; the wheel picks one. Empty until the host adds them (the host then plays their own pick). */
  readonly songs: readonly BarsSong[]
}

/** After the rounds, the leading team may go double or nothing on its Bar for Bar points. */
export interface BarsBonus {
  readonly title: string
  readonly categories: readonly BarsBonusCategory[]
}

/**
 * Bar for Bar: each team sends a representative. Round by round, the host plays their song,
 * pauses, and they finish the lyrics. Then the leader can gamble on a bonus song.
 */
export interface BarsQuestion {
  readonly id: string
  readonly kind: 'bars'
  readonly value: number
  readonly title: string
  readonly levels: readonly BarsLevel[]
  readonly bonus?: BarsBonus
}

/** The four Trivia Crack subjects, in the order they're played and revealed. */
export type CrackSubject = 'math' | 'science' | 'geography' | 'history'

/** One stop on a journey: a country (as named on the world map) and where on it to pin the stop. */
export interface JourneyStop {
  readonly country: string
  /** [longitude, latitude], e.g. the capital. */
  readonly at: readonly [number, number]
}

export interface CrackItem {
  readonly subject: CrackSubject
  readonly prompt: string
  /** What the TV shows on the reveal: keep it short. */
  readonly answer: string
  /** For the host only (on the remote): what else to accept, or why. Never shown on the TV or phones. */
  readonly note?: string
  /** Answered out loud by a representative: nothing to type on the phone, and the host calls every team. */
  readonly aloud?: boolean
  /** A route to animate on a map of Europe when this subject is revealed. */
  readonly journey?: readonly JourneyStop[]
  /**
   * A Daily Double Math Ladder instead of a typed question: each team's fastest math person races up a
   * ladder of quick sums for `seconds`; the highest takes `points`. Always the tile's last subject.
   */
  readonly ladder?: { readonly seconds: number; readonly points: number }
}

/**
 * Trivia Crack: one question from each subject, each worth a quarter of the tile. Every team
 * types all four answers; the host judges them. The picking team keeps the subjects it got right,
 * and each one it missed trickles down to the next team (in turn) that got it.
 */
export interface CrackQuestion {
  readonly id: string
  readonly kind: 'crack'
  readonly value: number
  readonly title: string
  readonly questions: readonly CrackItem[]
}

export type Question =
  | CrackQuestion
  | StandardQuestion
  | FermiQuestion
  | SpellingQuestion
  | SledQuestion
  | EventQuestion
  | TensQuestion
  | BarsQuestion

export interface Category {
  readonly id: string
  readonly title: string
  readonly blurb: string
  readonly questions: readonly Question[]
}

export interface Board {
  readonly categories: readonly Category[]
  /** Point values taken off the board and kept as bonus rounds the host opens from the remote. */
  readonly bonusValues?: readonly number[]
}

export interface Team {
  readonly id: string
  readonly name: string
  readonly score: number
}

/** `nobody` records a present closed with no winner, so it can be undone; it has no team. */
export type ScoreEventKind = 'award' | 'penalty' | 'adjust' | 'nobody'

export interface ScoreEvent {
  readonly kind: ScoreEventKind
  readonly teamId: string
  readonly delta: number
  readonly questionId: string | null
  /** Events awarded together (one question, several teams) share a group and undo together. */
  readonly group?: string
}

export interface GameSettings {
  readonly wrongAnswersLosePoints: boolean
  readonly soundOn: boolean
  readonly timerSeconds: number
  /** Start the timer (and its music) as soon as a question opens. */
  readonly autoStartTimer: boolean
}

export type Phase = 'setup' | 'playing' | 'finished'

/** A Bar for Bar round in progress. */
export interface BarsProgress {
  readonly started: boolean
  /** Whether the current turn's lyrics are showing on the TV. */
  readonly lyricsShown: boolean
  /** One result per finished turn, in turn order (level by level, team by team). */
  readonly results: readonly boolean[]
  /** The wheel's pick for each turn: a song index in that turn's level, or null if not spun. */
  readonly picks: readonly (number | null)[]
  readonly bonus: BarsBonusProgress
}

/** The double-or-nothing bonus, filled in step by step (null = not decided yet). */
export interface BarsBonusProgress {
  /** Who gambles, when the host had to break a tie for the lead. */
  readonly teamId: string | null
  readonly gamble: boolean | null
  readonly category: number | null
  /** The song index the wheel landed on, in that category. */
  readonly song: number | null
  readonly result: boolean | null
}

/** A Daily Tens round in progress. Saved, so a refresh mid-round keeps every guess. */
export interface TensProgress {
  readonly started: boolean
  /** The host ended the round early. */
  readonly ended: boolean
  /** Every guess, in the order they arrived; found items, lives and the winner come from this. */
  readonly guesses: readonly { readonly teamId: string; readonly text: string }[]
}

/** How far a Sled Run has gone. Saved, so a refresh mid-round doesn't lose the runs so far. */
export interface SledProgress {
  /** False while the intro screen is up; the host starts the race when they've explained it. */
  readonly started: boolean
  /** The run being played; equals the number of runs once the round is over. */
  readonly stage: number
  /** Every team's answer on each revealed run, in order. */
  readonly answers: readonly Readonly<Record<string, string>>[]
  /** Unlisted answers accepted as off-piste in older saves (see `allowKey`). */
  readonly allowed: readonly string[]
  /** Unlisted answers the host judged valid, and the trail the host gave them (keyed like `allowKey`). */
  readonly ratings: Readonly<Record<string, TrailTier>>
  /** Close-enough answers the host accepted, corrected to the listed answer (keyed like `allowKey`). */
  readonly corrections: Readonly<Record<string, string>>
  /** Teams whose answer has been revealed on the current run; the rest stay hidden. */
  readonly shown: readonly string[]
}

/** One team on the Math Ladder: the sum it's on, how high it is, and the sum it last slipped on. */
export interface LadderClimber {
  readonly step: number
  readonly height: number
  /** A miss only costs a rung once per sum. */
  readonly slippedOn: number | null
}

export interface LadderProgress {
  /** When the host started it (the TV's clock), or null before. */
  readonly startedAt: number | null
  readonly over: boolean
  readonly climbers: Readonly<Record<string, LadderClimber>>
}

/** A Trivia Crack tile in progress. Saved, so a refresh keeps every answer and the host's calls. */
export interface CrackProgress {
  readonly started: boolean
  /** Answering is over (everyone locked in, or the host closed it). */
  readonly closed: boolean
  /** Each team's locked-in answer per subject. */
  readonly answers: Readonly<Record<string, Partial<Readonly<Record<CrackSubject, string>>>>>
  /** The host's call on each answer, keyed `subject:teamId`. */
  readonly marks: Readonly<Record<string, boolean>>
  /** How many subjects have been revealed on the TV, in order. */
  readonly revealed: number
  readonly ladder: LadderProgress
}

export interface GameState {
  readonly phase: Phase
  readonly teams: readonly Team[]
  readonly usedQuestionIds: readonly string[]
  readonly activeQuestionId: string | null
  readonly history: readonly ScoreEvent[]
  readonly settings: GameSettings
  readonly sledRuns: Readonly<Record<string, SledProgress>>
  readonly tensRuns: Readonly<Record<string, TensProgress>>
  readonly barsRuns: Readonly<Record<string, BarsProgress>>
  readonly crackRuns: Readonly<Record<string, CrackProgress>>
  /**
   * Shifts whose pick it is. The pick rotates with every finished question, so the picker is
   * derived from how many are done plus this offset (see `pickerId`), and undo rewinds it for free.
   */
  readonly pickOffset: number
}
