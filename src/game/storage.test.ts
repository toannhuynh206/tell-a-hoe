import { afterEach, describe, expect, it, vi } from 'vitest'
import { STORAGE_KEY } from './constants'
import { createInitialState, gameReducer } from './reducer'
import { loadGame, saveGame } from './storage'

const quiet = () => vi.spyOn(console, 'warn').mockImplementation(() => undefined)

afterEach(() => vi.restoreAllMocks())

describe('storage', () => {
  it('round-trips a game', () => {
    const state = gameReducer(createInitialState(), { type: 'START_GAME', teamNames: ['A', 'B', 'C'] })
    expect(saveGame(state)).toBe(true)
    expect(loadGame()).toEqual(state)
  })

  it('returns null when nothing is saved', () => {
    expect(loadGame()).toBeNull()
  })

  it('rejects corrupt JSON', () => {
    const warn = quiet()
    localStorage.setItem(STORAGE_KEY, '{not json')
    expect(loadGame()).toBeNull()
    expect(warn).toHaveBeenCalled()
  })

  it('rejects data with the wrong shape', () => {
    const warn = quiet()
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ phase: 'party', teams: [] }))
    expect(loadGame()).toBeNull()
    expect(warn).toHaveBeenCalled()
  })

  it('reports failure when storage throws', () => {
    quiet()
    const broken = { setItem: () => { throw new Error('quota') } } as unknown as Storage
    expect(saveGame(createInitialState(), broken)).toBe(false)
  })
})

describe('older saves', () => {
  it('loads a game saved before Sled Runs existed', () => {
    const { sledRuns: _dropped, ...old } = createInitialState()
    localStorage.setItem(STORAGE_KEY, JSON.stringify(old))
    expect(loadGame()?.sledRuns).toEqual({})
  })
})

describe('older settings', () => {
  it('turns on the auto-start timer for games saved before that setting existed', () => {
    const state = createInitialState()
    const { autoStartTimer: _dropped, ...oldSettings } = state.settings
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, settings: oldSettings }))
    expect(loadGame()?.settings.autoStartTimer).toBe(true)
  })
})

describe('old default team names', () => {
  it('renames a saved "Team Tinsel" or "Team Gingerbread" to today\'s default, and leaves custom names alone', () => {
    const storage = new Map<string, string>()
    const fake = { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v) } as unknown as Storage
    for (const old of ['Team Tinsel', 'Team Gingerbread']) {
      const state = gameReducer(createInitialState(), { type: 'RENAME_TEAM', teamId: 'team-1', name: old })
      const custom = gameReducer(state, { type: 'RENAME_TEAM', teamId: 'team-2', name: 'Sugar Plums' })
      saveGame(custom, fake)
      expect(loadGame(fake)?.teams.map((t) => t.name)).toEqual(['Team Grinch', 'Sugar Plums', 'Team Mistletoe'])
    }
  })
})
