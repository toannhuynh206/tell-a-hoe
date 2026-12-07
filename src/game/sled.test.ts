import { describe, expect, it } from 'vitest'
import {
  allowKey,
  describeRun,
  judgeRun,
  MAX_RUN_POINTS,
  nextToShow,
  sledAwards,
  sledStandings,
  TIERS,
  trailEntries,
} from './sled'
import type { SledProgress, SledQuestion, SledRun } from './types'

const reindeerRun: SledRun = {
  mountain: 'the Matterhorn',
  prompt: "Name one of Santa's reindeer",
  answers: {
    bunny: ['Rudolph'],
    green: ['Dasher', 'Dancer'],
    blue: ['Comet', 'Cupid'],
    black: [['Donner', 'Donder']],
    doubleBlack: ['Blitzen'],
  },
}

const movieRun: SledRun = {
  mountain: 'Mont Blanc',
  prompt: 'Name a Christmas movie',
  answers: { bunny: ['Home Alone', 'Elf'], blue: ['Die Hard'], doubleBlack: ['Krampus'] },
}

const sled: SledQuestion = { id: 'sled', kind: 'sled', value: 400, title: 'Sled Race', runs: [reindeerRun, movieRun] }
const TEAMS = ['team-1', 'team-2', 'team-3']

describe('tiers', () => {
  it('use Krillion-style names, and points double as how far down the mountain (out of 100) a sled stops', () => {
    expect(TIERS.bunny).toEqual({ label: 'Bunny Hill', points: 10 })
    expect(TIERS.green).toEqual({ label: 'Green', points: 30 })
    expect(TIERS.blue).toEqual({ label: 'Blue', points: 60 })
    expect(TIERS.black).toEqual({ label: 'Black', points: 85 })
    expect(TIERS.doubleBlack).toEqual({ label: 'Double Black', points: 100 })
    expect(TIERS.offPiste).toEqual({ label: 'Off-Piste', points: 15 })
    expect(MAX_RUN_POINTS).toBe(100)
  })
})

describe('trailEntries', () => {
  it('flattens tiers, with aliases from nested lists', () => {
    const entries = trailEntries(reindeerRun)
    expect(entries).toHaveLength(7)
    expect(entries.find((e) => e.text === 'Donner')).toEqual({ text: 'Donner', aliases: ['Donder'], tier: 'black' })
  })
})

describe('judgeRun', () => {
  it('counts listed answers and their aliases straight away, whatever the capitals or a plural s', () => {
    expect(judgeRun(reindeerRun, 'rudolph', false)).toMatchObject({ outcome: 'run', tier: 'bunny', points: 10, matched: 'Rudolph' })
    expect(judgeRun(reindeerRun, 'DONDER!', false)).toMatchObject({ tier: 'black', points: 85, matched: 'Donner' })
    expect(judgeRun(movieRun, 'the elfs', false)).toMatchObject({ tier: 'bunny', matched: 'Elf' })
  })

  it('leaves a close answer to the host: a wipeout with a suggestion, until the host accepts it', () => {
    expect(judgeRun(reindeerRun, 'Rulodph', false)).toEqual({
      outcome: 'wipeout',
      tier: null,
      points: 0,
      matched: null,
      suggestion: { text: 'Rudolph', tier: 'bunny' },
    })
    expect(judgeRun(reindeerRun, 'Blitzan', false).suggestion).toEqual({ text: 'Blitzen', tier: 'doubleBlack' })
    // Accepted: corrected to the listed answer and scored at its tier.
    expect(judgeRun(reindeerRun, 'Rulodph', { correction: 'Rudolph' })).toMatchObject({ outcome: 'run', tier: 'bunny', points: 10, matched: 'Rudolph' })
  })

  it('suggests a full name from part of it', () => {
    const books: SledRun = { mountain: 'Denali', prompt: 'Name a book hero', answers: { bunny: ['Katniss Everdeen'], blue: ['Alex Rider'] } }
    expect(judgeRun(books, 'Katniss', false).suggestion).toEqual({ text: 'Katniss Everdeen', tier: 'bunny' })
    expect(judgeRun(books, 'rider', false).suggestion).toEqual({ text: 'Alex Rider', tier: 'blue' })
  })

  it('wipes out on answers that are not on the trail map, unless the host allows them off-piste', () => {
    expect(judgeRun(reindeerRun, 'Olive', false)).toEqual({ outcome: 'wipeout', tier: null, points: 0, matched: null, suggestion: null })
    expect(judgeRun(reindeerRun, 'Olive', true)).toEqual({ outcome: 'run', tier: 'offPiste', points: 15, matched: null, suggestion: null })
  })

  it('scores an unlisted answer on whatever trail the host gives it', () => {
    expect(judgeRun(reindeerRun, 'Frosty', { rating: 'black' })).toMatchObject({ outcome: 'run', tier: 'black', points: 85 })
    expect(judgeRun(reindeerRun, 'Frosty', { rating: 'doubleBlack' })).toMatchObject({ tier: 'doubleBlack', points: 100 })
  })

  it('treats a blank answer as staying at the top', () => {
    expect(judgeRun(reindeerRun, '  ', false)).toEqual({ outcome: 'empty', tier: null, points: 0, matched: null, suggestion: null })
  })
})

describe('describeRun', () => {
  it('reads like Krillion', () => {
    expect(describeRun(judgeRun(reindeerRun, 'Blitzen', false))).toBe('Double Black! 100 pts')
    expect(describeRun(judgeRun(reindeerRun, 'Donner', false))).toBe('Black! 85 pts')
    expect(describeRun(judgeRun(reindeerRun, 'Olive', false))).toBe('Wipeout! Not on the trail map')
    expect(describeRun(judgeRun(reindeerRun, '', false))).toBe('No answer')
  })
})

describe('standings and awards', () => {
  const progress: SledProgress = {
    started: true,
    shown: [],
    stage: 2,
    answers: [
      { 'team-1': 'Rudolph', 'team-2': 'Blitzen', 'team-3': 'Olive' },
      { 'team-1': 'Krampus', 'team-2': 'Elf' },
    ],
    allowed: [allowKey(0, 'team-3')],
    corrections: {},
    ratings: {},
  }

  it('adds up each team’s points across the races', () => {
    const standings = sledStandings(sled, progress, TEAMS)
    expect(standings.map((s) => [s.teamId, s.points])).toEqual([
      ['team-1', 110],
      ['team-2', 110],
      ['team-3', 15],
    ])
    expect(standings[2].results.map((r) => r.outcome)).toEqual(['run', 'empty'])
  })

  it('gives the whole tile to the most points, and to every team tied for the lead', () => {
    expect(sledAwards(sled, progress, TEAMS)).toEqual([
      { teamId: 'team-1', value: 400 },
      { teamId: 'team-2', value: 400 },
    ])
    const clearWinner = { ...progress, answers: [{ 'team-1': 'Blitzen', 'team-2': 'Rudolph' }] }
    expect(sledAwards(sled, clearWinner, TEAMS)).toEqual([{ teamId: 'team-1', value: 400 }])
  })

  it('pays nothing when nobody scored', () => {
    expect(sledAwards(sled, { started: true, stage: 0, answers: [], allowed: [],
    corrections: {},
    ratings: {}, shown: [] }, TEAMS)).toEqual([])
  })
})

describe('hidden answers during a reveal', () => {
  const midReveal: SledProgress = {
    started: true,
    stage: 1,
    answers: [{ 'team-1': 'Rudolph', 'team-2': 'Blitzen' }, { 'team-1': 'Krampus', 'team-2': 'Elf', 'team-3': 'Die Hard' }],
    allowed: [],
    corrections: {},
    ratings: {},
    shown: ['team-2'],
  }

  it('counts only the answers revealed so far on the current race', () => {
    const standings = sledStandings(sled, midReveal, TEAMS)
    expect(standings.map((s) => s.points)).toEqual([10, 110, 0])
    expect(standings[0].results[1]).toMatchObject({ outcome: 'hidden', points: 0 })
    expect(standings[1].results[1]).toMatchObject({ outcome: 'run', tier: 'bunny' })
  })

  it('knows who is next to reveal and when everyone has been', () => {
    expect(nextToShow(sled, midReveal, TEAMS)).toBe('team-1')
    expect(nextToShow(sled, { ...midReveal, shown: TEAMS }, TEAMS)).toBeNull()
    expect(nextToShow(sled, { ...midReveal, answers: midReveal.answers.slice(0, 1) }, TEAMS)).toBeNull()
  })
})
