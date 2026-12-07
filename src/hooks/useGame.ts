import { useEffect, useReducer } from 'react'
import { setSoundEnabled } from '../audio/engine'
import { STORAGE_KEY } from '../game/constants'
import { createInitialState, gameReducer, type GameAction } from '../game/reducer'
import type { GameState } from '../game/types'
import { loadGame, saveGame } from '../game/storage'

type SyncAction = GameAction | { type: 'SYNC'; state: GameState }

const syncingReducer = (state: GameState, action: SyncAction): GameState =>
  action.type === 'SYNC' ? action.state : gameReducer(state, action)

/** Game state that survives a page refresh and stays in step across TV tabs. */
export function useGame() {
  const [state, dispatch] = useReducer(syncingReducer, undefined, () => loadGame() ?? createInitialState())

  // Another TV tab saved the game: follow it, so no tab ever holds an out-of-date game.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return
      const saved = loadGame()
      if (saved) dispatch({ type: 'SYNC', state: saved })
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  useEffect(() => {
    saveGame(state)
  }, [state])

  useEffect(() => {
    setSoundEnabled(state.settings.soundOn)
  }, [state.settings.soundOn])

  return { state, dispatch }
}
