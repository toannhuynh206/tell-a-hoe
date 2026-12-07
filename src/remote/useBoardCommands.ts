import type { GameAction } from '../game/reducer'
import type { GameState } from '../game/types'
import { useRemoteCommands, type CommandBus } from './commandBus'

interface BoardActions {
  readonly open: (questionId: string) => void
}

/** Remote commands that work from the board, setup, and winner screens (not inside a question). */
export function useBoardCommands(
  state: GameState,
  dispatch: (action: GameAction) => void,
  actions: BoardActions,
  bus: CommandBus,
): void {
  const playing = state.phase === 'playing'
  const onBoard = playing && state.activeQuestionId === null

  useRemoteCommands(
    {
      'start-game': () => state.phase === 'setup' && dispatch({ type: 'START_GAME', teamNames: state.teams.map((t) => t.name) }),
      open: ({ questionId }) => onBoard && !state.usedQuestionIds.includes(questionId) && actions.open(questionId),
      'set-picker': ({ teamId }) => playing && dispatch({ type: 'SET_PICKER', teamId }),
      undo: () => dispatch({ type: 'UNDO' }),
      sound: () => dispatch({ type: 'UPDATE_SETTINGS', settings: { soundOn: !state.settings.soundOn } }),
      'end-game': () => playing && dispatch({ type: 'END_GAME' }),
      resume: () => state.phase === 'finished' && dispatch({ type: 'RESUME_GAME' }),
    },
    bus,
  )
}
