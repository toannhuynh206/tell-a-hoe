import { useState, type FormEvent } from 'react'
import { MAX_TEAM_NAME_LENGTH } from '../game/constants'
import { standings } from '../game/selectors'
import type { PublicView } from '../shared/protocol'

type PublicTeam = PublicView['teams'][number]

interface Props {
  readonly team: PublicTeam
  readonly teams: readonly PublicTeam[]
  readonly onRename: (name: string) => void
  readonly onLeave: () => void
}

export function TeamHeader({ team, teams, onRename, onLeave }: Props) {
  const [draft, setDraft] = useState<string | null>(null)
  const place = standings(teams).findIndex((t) => t.id === team.id) + 1
  const anyScore = teams.some((t) => t.score !== 0)

  const save = (event: FormEvent) => {
    event.preventDefault()
    const name = (draft ?? '').trim()
    if (name) onRename(name)
    setDraft(null)
  }

  return (
    <header className="phone-team">
      {draft === null ? (
        <div className="phone-team__row">
          <h1 className="phone-team__name">{team.name}</h1>
          <button type="button" className="button button--small" onClick={() => setDraft(team.name)}>
            Rename
          </button>
        </div>
      ) : (
        <form className="phone-team__rename" onSubmit={save}>
          <label className="visually-hidden" htmlFor="team-name">
            Team name
          </label>
          <input
            id="team-name"
            value={draft}
            maxLength={MAX_TEAM_NAME_LENGTH}
            autoFocus
            autoComplete="off"
            onChange={(e) => setDraft(e.target.value)}
          />
          <button type="submit" className="button button--primary button--small" disabled={!draft.trim()}>
            Save
          </button>
        </form>
      )}
      <p className="phone-team__score">
        <strong>{team.score.toLocaleString()}</strong> points
        {anyScore && <span className="phone-team__place">#{place} of {teams.length}</span>}
      </p>
      <button type="button" className="phone-team__leave" onClick={onLeave}>
        Switch team
      </button>
    </header>
  )
}
