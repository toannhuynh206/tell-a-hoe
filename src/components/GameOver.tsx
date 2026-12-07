import { useEffect, useRef } from 'react'
import { playFanfare } from '../audio/sounds'
import { celebrateWinner } from '../effects/celebrate'
import { leaders, standings } from '../game/selectors'
import { TEAM_COLORS, teamStyle } from '../game/teams'
import type { Team } from '../game/types'
import './GameOver.css'

interface Props {
  readonly teams: readonly Team[]
  readonly onPlayAgain: () => void
  readonly onBackToBoard: () => void
  readonly canGoBack: boolean
}

function headline(winners: readonly Team[]): string {
  if (winners.length === 0) return 'Nobody scored. Impressive, honestly.'
  if (winners.length === 1) return `${winners[0].name} wins!`
  return `It's a tie: ${winners.map((t) => t.name).join(' & ')}`
}

export function GameOver({ teams, onPlayAgain, onBackToBoard, canGoBack }: Props) {
  const winners = leaders(teams)
  const ranked = standings(teams)

  const celebrated = useRef(false)

  useEffect(() => {
    // Guard so React's dev-mode double effect doesn't play the fanfare twice.
    if (celebrated.current) return
    celebrated.current = true
    playFanfare()
    celebrateWinner(TEAM_COLORS)
  }, [])

  return (
    <main className="gameover">
      <p className="gameover__kicker">Final scores</p>
      <h1 className="gameover__headline">{headline(winners)}</h1>
      <ol className="gameover__standings">
        {ranked.map((team) => {
          const index = teams.findIndex((t) => t.id === team.id)
          return (
            <li key={team.id} className="gameover__row" style={teamStyle(index)}>
              <span className="gameover__name">{team.name}</span>
              <span className="gameover__score">{team.score.toLocaleString()}</span>
            </li>
          )
        })}
      </ol>
      <div className="gameover__actions">
        <button type="button" className="button button--primary" onClick={onPlayAgain}>
          Play again
        </button>
        {canGoBack && (
          <button type="button" className="button button--ghost" onClick={onBackToBoard}>
            Back to the board
          </button>
        )}
      </div>
    </main>
  )
}
