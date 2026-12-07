import type { GameAction } from '../game/reducer'
import { leaders } from '../game/selectors'
import type { Team } from '../game/types'
import { TeamCard } from './TeamCard'
import './Scoreboard.css'

interface Props {
  readonly teams: readonly Team[]
  readonly editing: boolean
  readonly connectedTeamIds: readonly string[]
  readonly pickerId: string
  readonly dispatch: (action: GameAction) => void
}

export function Scoreboard({ teams, editing, connectedTeamIds, pickerId, dispatch }: Props) {
  const leaderIds = new Set(leaders(teams).map((t) => t.id))

  return (
    <section className="scoreboard" aria-label="Scores">
      {teams.map((team, i) => (
        <TeamCard
          key={team.id}
          team={team}
          index={i}
          leading={leaderIds.has(team.id)}
          editing={editing}
          phoneConnected={connectedTeamIds.includes(team.id)}
          picking={team.id === pickerId}
          onAdjust={(delta) => dispatch({ type: 'ADJUST_SCORE', teamId: team.id, delta })}
          onRename={(name) => dispatch({ type: 'RENAME_TEAM', teamId: team.id, name })}
        />
      ))}
    </section>
  )
}
