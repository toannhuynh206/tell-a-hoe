import { describe, expect, it } from 'vitest'
import { normalizeAnswer } from '../../game/answers'
import { judgeRun, trailEntries } from '../../game/sled'
import { BOARD } from '../board'
import { ANIMATED_SONGS_RUN } from './animatedSongs'
import { BOOK_HEROES_RUN } from './bookHeroes'
import { GREEN_PRODUCE_RUN } from './greenProduce'

const BANKS = { songs: ANIMATED_SONGS_RUN, books: BOOK_HEROES_RUN, produce: GREEN_PRODUCE_RUN }
const loose = (text: string) => normalizeAnswer(text).replace(/s$/, '')

describe('Sled Race answer banks', () => {
  it.each(Object.entries(BANKS))('%s: big, and no answer is listed twice', (_, run) => {
    const entries = trailEntries(run)
    expect(entries.length).toBeGreaterThan(150)
    const seen = new Map<string, string>()
    const clashes: string[] = []
    for (const entry of entries) {
      for (const form of [entry.text, ...(entry.aliases ?? [])]) {
        const key = loose(form)
        const owner = seen.get(key)
        if (owner !== undefined && owner !== entry.text) clashes.push(`${form} (${entry.text} / ${owner})`)
        seen.set(key, entry.text)
      }
    }
    expect(clashes).toEqual([])
  })

  it('has the Krillion answers all the way down, and the Plankton picks on the bunny hill', () => {
    expect(judgeRun(ANIMATED_SONGS_RUN, 'whistle stop', false)).toMatchObject({ tier: 'doubleBlack' })
    expect(judgeRun(BOOK_HEROES_RUN, 'Tom Swift', false)).toMatchObject({ tier: 'doubleBlack' })
    expect(judgeRun(GREEN_PRODUCE_RUN, 'loofah', false)).toMatchObject({ tier: 'doubleBlack', matched: 'Luffa' })
    expect(judgeRun(ANIMATED_SONGS_RUN, 'Let it go', false)).toMatchObject({ tier: 'bunny' })
    expect(judgeRun(BOOK_HEROES_RUN, 'harry potter', false)).toMatchObject({ tier: 'bunny' })
    expect(judgeRun(GREEN_PRODUCE_RUN, 'Broccoli', false)).toMatchObject({ tier: 'bunny' })
    expect(judgeRun(BOOK_HEROES_RUN, 'Alex Rider', false)).toMatchObject({ tier: 'blue' })
    expect(judgeRun(GREEN_PRODUCE_RUN, 'bok choy', false)).toMatchObject({ tier: 'blue' })
  })

  it('offers close spellings to the host instead of wiping out silently', () => {
    expect(judgeRun(GREEN_PRODUCE_RUN, 'brocoli', false).suggestion).toEqual({ text: 'Broccoli', tier: 'bunny' })
    expect(judgeRun(BOOK_HEROES_RUN, 'Katnis', false).suggestion?.text).toBe('Katniss Everdeen')
    expect(judgeRun(ANIMATED_SONGS_RUN, 'hakuna matatta', false).suggestion?.text).toBe('Hakuna Matata')
  })

  it('keeps the reindeer race first, then the three new races', () => {
    const sled = BOARD.categories.flatMap((c) => c.questions).find((q) => q.id === 'tricky-100')
    expect(sled?.kind === 'sled' && sled.runs.map((r) => r.mountain)).toEqual(['the Matterhorn', 'Mont Blanc', 'Mount Fuji', 'Denali'])
  })
})
