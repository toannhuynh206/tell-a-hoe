/**
 * Messages between the host screen, the party server, and team phones.
 * Shared by the browser and the Node server, so imports use explicit `.ts` extensions.
 */
import { z } from 'zod'
import { MAX_TEAM_NAME_LENGTH } from '../game/constants.ts'

export const MAX_ANSWER_LENGTH = 80
export const DEV_PARTY_PORT = 3001
export const PARTY_PORT = 3000
export const PHONE_PATH = '/play'
export const REMOTE_PATH = '/remote'
export const PRACTICE_PATH = '/practice'

const teamId = z.string().regex(/^team-\d{1,2}$/)
const questionId = z.string().min(1).max(64)

// ---------- Phone -> server ----------

export const phoneHelloSchema = z.object({ token: z.string().min(16).max(64) })
export const claimSchema = z.object({ teamId })
export const renameSchema = z.object({ name: z.string().trim().min(1).max(MAX_TEAM_NAME_LENGTH) })
export const answerSchema = z.object({ questionId, text: z.string().trim().min(1).max(MAX_ANSWER_LENGTH) })

// ---------- Host -> server -> phones ----------

/** How a phone takes part: type a number or text, or nothing (the team answers out loud on its turn). */
export type InputMode = 'none' | 'number' | 'text'

export const publicVerdictSchema = z.object({ correct: z.boolean(), points: z.number().int(), detail: z.string() })

const tensTeamSchema = z.object({
  /** Found items as rank (1–10) and the listed answer; `text` is blank for other teams. */
  found: z.array(z.object({ rank: z.number().int().min(1), text: z.string() })),
  livesLeft: z.number().int().min(0),
  finished: z.boolean(),
  out: z.boolean(),
})

export const tensViewSchema = z.object({
  started: z.boolean(),
  size: z.number().int().min(1),
  lives: z.number().int().min(1),
  /** Every option (the answers plus decoys, A to Z) for the phone's picker. */
  wordBank: z.array(z.string()).nullable(),
  teams: z.record(z.string(), tensTeamSchema),
  over: z.boolean(),
  winners: z.array(teamId),
  /** The full ranked list, once the round is over. */
  list: z.array(z.string()).nullable(),
})
export type TensView = z.infer<typeof tensViewSchema>

const crackSubject = z.enum(['math', 'science', 'geography', 'history'])
const crackStage = z.enum(['ready', 'answering', 'judging', 'ladder', 'done'])
const ladderState = z.enum(['waiting', 'climbing', 'over'])

/** Trivia Crack for phones: the four questions once started, and each answer and winner once revealed. */
export const crackViewSchema = z.object({
  stage: crackStage,
  /** The first Trivia Crack of the game opens on the rules. */
  intro: z.boolean(),
  /** Points per subject. */
  piece: z.number().int(),
  subjects: z.array(
    z.object({
      subject: crackSubject,
      label: z.string(),
      /** Answered out loud by a representative: nothing to type. */
      aloud: z.boolean(),
      /** Null until the host starts the round. */
      prompt: z.string().nullable(),
      /** Null until this subject is revealed. */
      answer: z.string().nullable(),
      winner: teamId.nullable(),
      /** Everyone who took it (a Math Ladder tie can have several). */
      winners: z.array(teamId),
      points: z.number().int(),
      /** This subject is the Math Ladder. */
      ladder: z.boolean(),
      revealed: z.boolean(),
    }),
  ),
  /** The Math Ladder, when this tile has one. Its sums come from the tile id, the same for everyone. */
  ladder: z
    .object({
      state: ladderState,
      seconds: z.number().int(),
      points: z.number().int(),
      heights: z.record(z.string(), z.number().int()),
      steps: z.record(z.string(), z.number().int()),
      /** Teams whose last try on their current sum was wrong. */
      stuck: z.array(teamId),
    })
    .nullable(),
  /** Teams that have locked in all four answers. */
  locked: z.array(teamId),
  totals: z.record(z.string(), z.number().int()),
})
export type CrackView = z.infer<typeof crackViewSchema>

export const publicQuestionSchema = z.object({
  id: questionId,
  kind: z.enum(['standard', 'fermi', 'spelling', 'sled', 'event', 'tens', 'bars', 'crack']),
  category: z.string(),
  value: z.number().int(),
  /** Null for spelling, where the word must stay secret. */
  prompt: z.string().nullable(),
  clues: z.array(z.string()),
  unit: z.string().nullable(),
  inputMode: z.enum(['none', 'number', 'text']),
  revealed: z.boolean(),
  /** Only present after the reveal. */
  answer: z.string().nullable(),
  /** Turn order for answering out loud (picking team first); empty when everyone types. */
  answerOrder: z.array(teamId),
  /** The team whose turn it is to answer, until the reveal. */
  answering: teamId.nullable(),
  missed: z.array(teamId),
  submitted: z.array(teamId),
  /** Only present after the reveal. */
  verdicts: z.record(z.string(), publicVerdictSchema).nullable(),
  /** After a Fermi reveal: the napkin math for estimating the answer. */
  explanation: z.array(z.string()),
  /** Daily Tens progress. Each phone only gets its own team's answers (the server blanks the rest). */
  tens: tensViewSchema.nullable(),
  crack: crackViewSchema.nullable(),
  /** Sled Run progress: which run this is, and how far down each team is after the runs revealed so far. */
  sled: z
    .object({
      run: z.number().int().min(1),
      runs: z.number().int().min(1),
      /** The intro screen is up; the race hasn't started yet. */
      intro: z.boolean(),
      /** The real mountain this race is on. */
      mountain: z.string(),
      /** Each team's total points so far (revealed answers only). */
      points: z.record(z.string(), z.number().int().min(0)),
      finished: z.boolean(),
    })
    .nullable(),
})

export const publicViewSchema = z.object({
  phase: z.enum(['setup', 'playing', 'finished']),
  teams: z.array(z.object({ id: teamId, name: z.string(), score: z.number().int() })),
  /** The team whose turn it is to pick a present. */
  pickerId: teamId.nullable(),
  question: publicQuestionSchema.nullable(),
})

export type PublicQuestion = z.infer<typeof publicQuestionSchema>
export type PublicView = z.infer<typeof publicViewSchema>

// ---------- Host remote (the host's own phone) ----------

export const remoteKeySchema = z.string().regex(/^[0-9a-f]{32}$/)
export const remoteHelloSchema = z.object({ key: remoteKeySchema })

/** Everything the host can do from the remote. The TV carries each one out exactly like a click. */
export const remoteCommandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('start-game') }),
  z.object({ type: z.literal('open'), questionId }),
  z.object({ type: z.literal('back') }),
  z.object({ type: z.literal('timer') }),
  z.object({ type: z.literal('reveal') }),
  z.object({ type: z.literal('award'), teamId }),
  z.object({ type: z.literal('wrong'), teamId }),
  z.object({ type: z.literal('nobody') }),
  z.object({ type: z.literal('give-out') }),
  z.object({ type: z.literal('sled-next') }),
  z.object({ type: z.literal('sled-show') }),
  z.object({ type: z.literal('sled-start') }),
  z.object({ type: z.literal('tens-start') }),
  z.object({ type: z.literal('bars-start') }),
  z.object({ type: z.literal('bars-lyrics'), shown: z.boolean() }),
  z.object({ type: z.literal('bars-result'), correct: z.boolean() }),
  z.object({ type: z.literal('bars-back') }),
  /** Spin the Bar for Bar wheel; `song` (an index in the level) rigs where it lands, else it's random. */
  z.object({ type: z.literal('bars-spin'), song: z.number().int().min(0).optional() }),
  /** Double or nothing: break a tie for the lead, take or refuse the gamble, pick the category. */
  z.object({ type: z.literal('bars-bonus-team'), teamId }),
  /** Start Bar for Bar over from the rules slide. */
  z.object({ type: z.literal('bars-reset') }),
  z.object({ type: z.literal('bars-bonus-gamble'), gamble: z.boolean() }),
  z.object({ type: z.literal('bars-bonus-category'), category: z.number().int().min(0) }),
  z.object({ type: z.literal('video'), action: z.enum(['play', 'pause', 'mute', 'unmute', 'volume-down', 'volume-up']) }),
  z.object({ type: z.literal('tens-end') }),
  /** Score an unlisted answer the host judged valid on this trail. */
  z.object({ type: z.literal('sled-rate'), teamId, tier: z.enum(['bunny', 'green', 'blue', 'black', 'doubleBlack']) }),
  /** Accept a close-enough answer as the listed answer it looks like. */
  z.object({ type: z.literal('sled-correct'), teamId }),
  z.object({ type: z.literal('set-picker'), teamId }),
  /** Trivia Crack: start the round, close answering, call one team's answer, reveal the next subject. */
  z.object({ type: z.literal('crack-start') }),
  z.object({ type: z.literal('crack-close') }),
  z.object({ type: z.literal('crack-mark'), subject: crackSubject, teamId, correct: z.boolean() }),
  z.object({ type: z.literal('crack-reveal') }),
  /** The Math Ladder: start the clock, or stop it early. */
  z.object({ type: z.literal('crack-ladder-start') }),
  z.object({ type: z.literal('crack-ladder-end') }),
  z.object({ type: z.literal('undo') }),
  z.object({ type: z.literal('sound') }),
  z.object({ type: z.literal('end-game') }),
  z.object({ type: z.literal('resume') }),
])
export type RemoteCommand = z.infer<typeof remoteCommandSchema>
export type RemoteCommandType = RemoteCommand['type']

const award = z.object({ teamId, value: z.number().int() })

/** What the host remote shows: the whole game, including answers (it's the host's answer card). */
export const remoteViewSchema = z.object({
  phase: z.enum(['setup', 'playing', 'finished']),
  teams: z.array(z.object({ id: teamId, name: z.string(), score: z.number().int() })),
  pickerId: teamId.nullable(),
  soundOn: z.boolean(),
  /** The TV's browser hasn't allowed sound yet: someone needs to click the TV once. */
  tvSoundBlocked: z.boolean(),
  canUndo: z.boolean(),
  board: z.array(
    z.object({
      title: z.string(),
      tiles: z.array(z.object({ id: questionId, value: z.number().int(), used: z.boolean() })),
    }),
  ),
  /** Rounds kept off the board, for the host to open whenever they like. */
  bonus: z.array(z.object({ id: questionId, category: z.string(), value: z.number().int(), used: z.boolean() })).default([]),
  question: z
    .object({
      id: questionId,
      kind: z.enum(['standard', 'fermi', 'spelling', 'sled', 'event', 'tens', 'bars', 'crack']),
      category: z.string(),
      value: z.number().int(),
      prompt: z.string(),
      answer: z.string(),
      /** Extra lines for the host: spelling clues, or a Sled Run's trail map. */
      notes: z.array(z.string()),
      revealed: z.boolean(),
      answerOrder: z.array(teamId),
      answering: teamId.nullable(),
      missed: z.array(teamId),
      submissions: z.record(z.string(), z.string()),
      timer: z.object({ running: z.boolean(), remaining: z.number().int() }).nullable(),
      /** Points ready to give out with one tap (Fermi closest, Sled Run final). */
      autoAwards: z.array(award),
      bars: z
        .object({
          started: z.boolean(),
          finished: z.boolean(),
          lyricsShown: z.boolean(),
          canGoBack: z.boolean(),
          turn: z
            .object({
              level: z.number().int(),
              levels: z.number().int(),
              levelName: z.string(),
              /** The host needs to spin the wheel for this rep's song (title etc. are blank until then). */
              needsSpin: z.boolean(),
              /** Songs still on the wheel, so the host can pick where it lands. */
              choices: z.array(z.object({ song: z.number().int(), title: z.string(), artist: z.string() })),
              points: z.number().int(),
              teamId,
              title: z.string(),
              artist: z.string(),
              cue: z.string(),
              lyrics: z.array(z.string()),
              hasVideo: z.boolean(),
              /** What the TV's video is doing, once it has loaded. */
              video: z
                .object({
                  ready: z.boolean(),
                  playing: z.boolean(),
                  muted: z.boolean(),
                  /** 0 to 100. */
                  volume: z.number().int().min(0).max(100),
                  error: z.string().nullable(),
                })
                .nullable(),
            })
            .nullable(),
          totals: z.record(z.string(), z.number().int()),
          /** The leader's double-or-nothing bonus, once the rounds are over. */
          bonus: z
            .object({
              stage: z.enum(['off', 'skipped', 'team', 'offer', 'category', 'spin', 'sing', 'done']),
              title: z.string(),
              tied: z.array(teamId),
              /** The team that picked this tile (they usually win a tie). */
              picker: teamId.nullable(),
              teamId: teamId.nullable(),
              stake: z.number().int(),
              categories: z.array(z.string()),
              category: z.string().nullable(),
              choices: z.array(z.object({ song: z.number().int(), title: z.string(), artist: z.string() })),
              /** The bonus song once it's picked; null while spinning, or when the category has no songs yet. */
              song: z.object({ title: z.string(), artist: z.string(), hasVideo: z.boolean() }).nullable(),
              gamble: z.boolean().nullable(),
              result: z.boolean().nullable(),
            })
            .nullable(),
          /** The TV video during the bonus song. */
          bonusVideo: z
                .object({
                  ready: z.boolean(),
                  playing: z.boolean(),
                  muted: z.boolean(),
                  /** 0 to 100. */
                  volume: z.number().int().min(0).max(100),
                  error: z.string().nullable(),
                })
                .nullable(),
        })
        .nullable(),
      crack: z
        .object({
          stage: crackStage,
          intro: z.boolean(),
          piece: z.number().int(),
          locked: z.array(teamId),
          /** The next subject to reveal (an index), or null once all are out. */
          next: z.number().int().nullable(),
          canReveal: z.boolean(),
          ladder: z
            .object({
              state: ladderState,
              seconds: z.number().int(),
              points: z.number().int(),
              heights: z.record(z.string(), z.number().int()),
              stuck: z.array(teamId),
            })
            .nullable(),
          totals: z.record(z.string(), z.number().int()),
          rounds: z.array(
            z.object({
              subject: crackSubject,
              label: z.string(),
              aloud: z.boolean(),
              prompt: z.string(),
              answer: z.string(),
              answers: z.record(z.string(), z.string()),
              marks: z.record(z.string(), z.boolean().nullable()),
              points: z.number().int(),
              ladder: z.boolean(),
              winners: z.array(teamId),
              winner: teamId.nullable(),
              decided: z.boolean(),
              revealed: z.boolean(),
            }),
          ),
        })
        .nullable(),
      tens: z
        .object({
          started: z.boolean(),
          over: z.boolean(),
          winners: z.array(teamId),
          list: z.array(z.string()),
          teams: z.record(
            z.string(),
            z.object({ found: z.array(z.number().int()), livesLeft: z.number().int(), misses: z.array(z.string()), finished: z.boolean(), out: z.boolean() }),
          ),
        })
        .nullable(),
      sled: z
        .object({
          run: z.number().int(),
          runs: z.number().int(),
          intro: z.boolean(),
          finished: z.boolean(),
          /** Revealed answers that aren't on the list (or that the host has scored): the host can give them a trail. */
          rateable: z.array(
            z.object({ teamId, typed: z.string(), tier: z.enum(['bunny', 'green', 'blue', 'black', 'doubleBlack']).nullable() }),
          ),
          /** Wipeouts that look like a listed answer: the host can accept them as that answer. */
          suggestions: z.array(
            z.object({ teamId, typed: z.string(), text: z.string(), label: z.string(), points: z.number().int() }),
          ),
          /** Teams whose answer is revealed on this run, and who's up next. */
          shown: z.array(teamId),
          nextToShow: teamId.nullable(),
        })
        .nullable(),
    })
    .nullable(),
})
export type RemoteView = z.infer<typeof remoteViewSchema>

// ---------- Acks ----------

export type HostHelloAck = { ok: true; joinUrl: string; remoteUrl: string } | { ok: false; reason: string }
export type RemoteHelloAck = { ok: boolean }
export type SessionAck = { teamId: string | null }
export type ClaimAck = { ok: true; teamId: string } | { ok: false; reason: string }

// ---------- Socket.IO event maps ----------

export interface ClientToServerEvents {
  'host:hello': (ack: (res: HostHelloAck) => void) => void
  'host:view': (view: PublicView) => void
  'host:remote-view': (view: RemoteView) => void
  'host:rotate-remote': (ack: (res: { remoteUrl: string }) => void) => void
  'remote:hello': (payload: z.infer<typeof remoteHelloSchema>, ack: (res: RemoteHelloAck) => void) => void
  'remote:command': (command: RemoteCommand) => void
  'phone:hello': (payload: z.infer<typeof phoneHelloSchema>, ack: (res: SessionAck) => void) => void
  'phone:claim': (payload: z.infer<typeof claimSchema>, ack: (res: ClaimAck) => void) => void
  'phone:release': () => void
  'phone:rename': (payload: z.infer<typeof renameSchema>) => void
  'phone:answer': (payload: z.infer<typeof answerSchema>) => void
}

export interface ServerToClientEvents {
  view: (view: PublicView) => void
  session: (res: SessionAck) => void
  notice: (message: string) => void
  presence: (connectedTeamIds: string[]) => void
  'remote:presence': (connectedRemotes: number) => void
  /** Another TV screen has taken over the game; this one should stop sending anything. */
  'host:replaced': () => void
  'remote:view': (view: RemoteView) => void
  'remote:command': (command: RemoteCommand) => void
  'team:rename': (payload: { teamId: string; name: string }) => void
  'team:answer': (payload: { teamId: string; questionId: string; text: string }) => void
}
