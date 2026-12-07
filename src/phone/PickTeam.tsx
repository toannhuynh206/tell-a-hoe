import { teamStyle } from '../game/teams'
import type { PublicView } from '../shared/protocol'

interface Props {
  readonly teams: PublicView['teams']
  readonly currentTeamId: string | null
  readonly onPick: (teamId: string) => void
}

export function PickTeam({ teams, currentTeamId, onPick }: Props) {
  if (teams.length === 0) return <p className="phone__message">Waiting for the host screen to open.</p>

  return (
    <section className="pick" aria-labelledby="pick-heading">
      <h2 id="pick-heading" className="pick__heading">
        Which team are you captaining?
      </h2>
      <ul className="pick__teams">
        {teams.map((team, i) => (
          <li key={team.id}>
            <button
              type="button"
              className="pick__team"
              style={teamStyle(i)}
              onClick={() => onPick(team.id)}
              aria-pressed={team.id === currentTeamId}
            >
              {team.name}
            </button>
          </li>
        ))}
      </ul>
      <p className="phone__hint">You can rename your team once you join.</p>
    </section>
  )
}
