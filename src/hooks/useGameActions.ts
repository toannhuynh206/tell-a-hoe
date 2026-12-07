import { useMemo } from 'react'
import { playCorrect, playOpen, playWrong } from '../audio/sounds'
import { burstFrom, originOf } from '../effects/celebrate'
import type { GameAction } from '../game/reducer'
import { teamColor } from '../game/teams'
import type { GameState, Question } from '../game/types'

const BIGGEST_TILE = 400

const teamCard = (teamId: string) => document.querySelector(`[data-team-id="${CSS.escape(teamId)}"]`)

/** Game actions paired with their sound and confetti, so components only call one thing. */
export function useGameActions(state: GameState, dispatch: (action: GameAction) => void) {
  const { teams } = state

  return useMemo(
    () => ({
      open(questionId: string) {
        playOpen()
        dispatch({ type: 'OPEN_QUESTION', questionId })
      },
      award(teamId: string, question: Question) {
        dispatch({ type: 'AWARD', teamId, questionId: question.id, value: question.value })
        playCorrect(question.value)
        const index = teams.findIndex((t) => t.id === teamId)
        // Wait a frame so the card is back on screen once the question closes.
        requestAnimationFrame(() =>
          burstFrom(teamColor(index), originOf(teamCard(teamId)), 0.5 + question.value / BIGGEST_TILE),
        )
      },
      awardMany(question: Question, awards: readonly { teamId: string; value: number }[]) {
        dispatch({ type: 'AWARD_MANY', questionId: question.id, awards })
        playCorrect(Math.max(...awards.map((a) => a.value)))
        requestAnimationFrame(() =>
          awards.forEach((a) => {
            const index = teams.findIndex((t) => t.id === a.teamId)
            burstFrom(teamColor(index), originOf(teamCard(a.teamId)), 0.5 + a.value / BIGGEST_TILE)
          }),
        )
      },
      miss(teamId: string, question: Question) {
        playWrong()
        dispatch({ type: 'PENALIZE', teamId, questionId: question.id, value: question.value })
      },
      nobody() {
        playWrong()
        dispatch({ type: 'COMPLETE_QUESTION' })
      },
    }),
    [dispatch, teams],
  )
}
