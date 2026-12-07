import { DEFAULT_TEAM_NAMES, RETIRED_TEAM_NAMES, STORAGE_KEY } from './constants'
import { gameStateSchema } from './schema'
import type { GameState } from './types'

/** Restores a saved game, or null if there is none or it's unreadable. Never throws. */
export function loadGame(storage: Storage = localStorage): GameState | null {
  try {
    const raw = storage.getItem(STORAGE_KEY)
    if (raw === null) return null
    const parsed = gameStateSchema.safeParse(JSON.parse(raw))
    if (!parsed.success) {
      console.warn('Ignoring saved game: it does not match the expected shape.', parsed.error.issues)
      return null
    }
    return withCurrentDefaultNames(parsed.data)
  } catch (error) {
    console.warn('Ignoring saved game: it could not be read.', error)
    return null
  }
}

/** A team still on an old default name (e.g. "Team Tinsel") gets today's default. Custom names stay. */
export function withCurrentDefaultNames(state: GameState): GameState {
  const teams = state.teams.map((team, i) =>
    RETIRED_TEAM_NAMES[i]?.includes(team.name) && DEFAULT_TEAM_NAMES[i] ? { ...team, name: DEFAULT_TEAM_NAMES[i] } : team,
  )
  return teams.some((t, i) => t !== state.teams[i]) ? { ...state, teams } : state
}

/** Saves the game. Returns false if storage is unavailable (private mode, quota). */
export function saveGame(state: GameState, storage: Storage = localStorage): boolean {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state))
    return true
  } catch (error) {
    console.warn('Could not save the game; progress will be lost on refresh.', error)
    return false
  }
}
