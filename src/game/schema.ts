import { z } from 'zod'
import { parseYouTube } from './youtube'

const id = z.string().min(1)

const baseQuestion = {
  id,
  value: z.number().int().positive(),
  prompt: z.string().min(1),
  answer: z.string().min(1),
}

const barsSongSchema = z.object({
  title: z.string().min(1),
  artist: z.string(),
  cue: z.string(),
  lyrics: z.array(z.string().min(1)),
  youtube: z.string().refine((link) => parseYouTube(link) !== null, 'Not a YouTube link').optional(),
})

const crackSubject = z.enum(['math', 'science', 'geography', 'history'])

export const questionSchema = z.discriminatedUnion('kind', [
  z.object({
    id,
    kind: z.literal('crack'),
    value: z.number().int().positive(),
    title: z.string().min(1),
    questions: z
      .array(
        z.object({
          subject: crackSubject,
          prompt: z.string().min(1),
          answer: z.string().min(1),
          note: z.string().min(1).optional(),
          aloud: z.boolean().optional(),
          journey: z
            .array(z.object({ country: z.string().min(1), at: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]) }))
            .min(2)
            .optional(),
          ladder: z.object({ seconds: z.number().int().positive(), points: z.number().int().positive() }).optional(),
        }),
      )
      .min(1)
      .refine((items) => new Set(items.map((q) => q.subject)).size === items.length, 'One question per subject')
      .refine((items) => items.every((q, i) => !q.ladder || i === items.length - 1), 'The Math Ladder goes last'),
  }),
  z.object({
    id,
    kind: z.literal('bars'),
    value: z.number().int().positive(),
    title: z.string().min(1),
    levels: z
      .array(
        z.object({
          name: z.string().optional(),
          points: z.number().int().positive(),
          songs: z.array(barsSongSchema).min(1),
        }),
      )
      .min(1),
    bonus: z
      .object({
        title: z.string().min(1),
        // Songs can be left empty until they're picked; the host then plays their own.
        categories: z.array(z.object({ name: z.string().min(1), songs: z.array(barsSongSchema) })).min(1),
      })
      .optional(),
  }),
  z.object({
    id,
    kind: z.literal('tens'),
    value: z.number().int().positive(),
    title: z.string().min(1),
    prompt: z.string().min(1),
    answers: z.array(z.union([z.string().min(1), z.tuple([z.string().min(1)], z.string().min(1))])).min(1),
    decoys: z.array(z.string().min(1)),
    example: z.string().min(1).optional(),
    lives: z.number().int().positive(),
  }),
  z.object({
    id,
    kind: z.literal('event'),
    value: z.number().int().positive(),
    title: z.string().min(1),
    tagline: z.string(),
    rules: z.array(z.string().min(1)),
  }),
  z.object({ ...baseQuestion, kind: z.literal('standard') }),
  z.object({
    ...baseQuestion,
    kind: z.literal('fermi'),
    numericAnswer: z.number().positive(),
    unit: z.string().optional(),
    napkin: z.array(z.string().min(1)).optional(),
  }),
  z.object({
    id,
    kind: z.literal('sled'),
    value: z.number().int().positive(),
    title: z.string().min(1),
    runs: z
      .array(
        z.object({
          mountain: z.string().min(1),
          prompt: z.string().min(1),
          answers: z.partialRecord(
            z.enum(['bunny', 'green', 'blue', 'black', 'doubleBlack']),
            z.array(z.union([z.string().min(1), z.tuple([z.string().min(1)], z.string().min(1))])),
          ),
        }),
      )
      .min(1),
  }),
  z.object({
    ...baseQuestion,
    kind: z.literal('spelling'),
    definition: z.string().min(1),
    sentence: z.string().min(1),
  }),
])

export const boardSchema = z
  .object({
    categories: z
      .array(z.object({ id, title: z.string().min(1), blurb: z.string(), questions: z.array(questionSchema).min(1) }))
      .min(1),
    bonusValues: z.array(z.number().int().positive()).optional(),
  })
  .refine(
    (board) => {
      const ids = board.categories.flatMap((c) => c.questions.map((q) => q.id))
      return new Set(ids).size === ids.length
    },
    { message: 'Question ids must be unique across the board' },
  )

export const gameStateSchema = z.object({
  phase: z.enum(['setup', 'playing', 'finished']),
  teams: z.array(z.object({ id, name: z.string().min(1), score: z.number().int() })).min(1),
  usedQuestionIds: z.array(id),
  activeQuestionId: id.nullable(),
  history: z.array(
    z.object({
      kind: z.enum(['award', 'penalty', 'adjust', 'nobody']),
      // Empty for "nobody got it".
      teamId: z.string(),
      delta: z.number().int(),
      questionId: id.nullable(),
      group: z.string().optional(),
    }),
  ),
  settings: z.object({
    wrongAnswersLosePoints: z.boolean(),
    soundOn: z.boolean(),
    timerSeconds: z.number().int().positive(),
    autoStartTimer: z.boolean().default(true),
  }),
  pickOffset: z.number().int().default(0),
  // Games saved before Sled Runs existed have no progress yet.
  barsRuns: z
    .record(
      z.string(),
      z.object({
        started: z.boolean(),
        lyricsShown: z.boolean(),
        results: z.array(z.boolean()),
        picks: z.array(z.number().int().min(0).nullable()).default([]),
        bonus: z
          .object({
            teamId: z.string().nullable(),
            gamble: z.boolean().nullable(),
            category: z.number().int().min(0).nullable(),
            song: z.number().int().min(0).nullable(),
            result: z.boolean().nullable(),
          })
          .default({ teamId: null, gamble: null, category: null, song: null, result: null }),
      }),
    )
    .default({}),
  // Games saved before Trivia Crack existed have none yet.
  crackRuns: z
    .record(
      z.string(),
      z.object({
        started: z.boolean(),
        closed: z.boolean(),
        answers: z.record(z.string(), z.partialRecord(crackSubject, z.string())),
        marks: z.record(z.string(), z.boolean()),
        revealed: z.number().int().min(0),
        ladder: z
          .object({
            startedAt: z.number().nullable(),
            over: z.boolean(),
            climbers: z.record(
              z.string(),
              z.object({ step: z.number().int().min(0), height: z.number().int().min(0), slippedOn: z.number().int().min(0).nullable() }),
            ),
          })
          .default({ startedAt: null, over: false, climbers: {} }),
      }),
    )
    .default({}),
  tensRuns: z
    .record(
      z.string(),
      z.object({
        started: z.boolean(),
        ended: z.boolean(),
        guesses: z.array(z.object({ teamId: z.string(), text: z.string() })),
      }),
    )
    .default({}),
  sledRuns: z
    .record(
      z.string(),
      z.object({
        // Races saved before the intro existed were already under way.
        started: z.boolean().default(true),
        stage: z.number().int().min(0),
        answers: z.array(z.record(z.string(), z.string())),
        allowed: z.array(z.string()),
        corrections: z.record(z.string(), z.string()).default({}),
        ratings: z.record(z.string(), z.enum(['bunny', 'green', 'blue', 'black', 'doubleBlack'])).default({}),
        shown: z.array(z.string()).default([]),
      }),
    )
    .default({}),
})
