import { useState, type FormEvent, type ReactNode } from 'react'
import { MAX_TEAM_NAME_LENGTH, TIMER_CHOICES } from '../game/constants'
import type { GameAction } from '../game/reducer'
import { teamStyle } from '../game/teams'
import type { GameState } from '../game/types'
import { Wordmark } from './Wordmark'
import './SetupScreen.css'

interface Props {
  readonly state: GameState
  readonly dispatch: (action: GameAction) => void
  /** The phone join panel. */
  readonly joinPanel: ReactNode
}

export function SetupScreen({ state, dispatch, joinPanel }: Props) {
  // Names being typed here. Untouched fields show the saved name, so names chosen on phones appear live.
  const [drafts, setDrafts] = useState<Readonly<Record<string, string>>>({})
  const { settings } = state

  const nameOf = (teamId: string, saved: string) => drafts[teamId] ?? saved

  const commit = (teamId: string) => {
    const draft = drafts[teamId]
    if (draft === undefined) return
    dispatch({ type: 'RENAME_TEAM', teamId, name: draft })
    setDrafts(({ [teamId]: _committed, ...rest }) => rest)
  }

  const start = (event: FormEvent) => {
    event.preventDefault()
    dispatch({ type: 'START_GAME', teamNames: state.teams.map((t) => nameOf(t.id, t.name)) })
  }

  return (
    <main className="setup">
      <Wordmark />
      <p className="setup__tagline">A Christmas quiz for three teams. Sixteen presents. One winner.</p>

      {joinPanel}

      <form className="setup__form" onSubmit={start}>
        <fieldset className="setup__teams">
          <legend className="setup__legend">Team names (captains can also set them from their phones)</legend>
          {state.teams.map((team, i) => (
            <label key={team.id} className="setup__team" style={teamStyle(i)}>
              <span className="visually-hidden">Team {i + 1} name</span>
              <input
                value={nameOf(team.id, team.name)}
                maxLength={MAX_TEAM_NAME_LENGTH}
                onChange={(e) => setDrafts((prev) => ({ ...prev, [team.id]: e.target.value }))}
                onBlur={() => commit(team.id)}
                placeholder={`Team ${i + 1}`}
              />
            </label>
          ))}
        </fieldset>

        <div className="setup__options">
          <label className="setup__option">
            <input
              type="checkbox"
              checked={settings.wrongAnswersLosePoints}
              onChange={(e) => dispatch({ type: 'UPDATE_SETTINGS', settings: { wrongAnswersLosePoints: e.target.checked } })}
            />
            Wrong answers lose points
          </label>
          <label className="setup__option">
            <input
              type="checkbox"
              checked={settings.autoStartTimer}
              onChange={(e) => dispatch({ type: 'UPDATE_SETTINGS', settings: { autoStartTimer: e.target.checked } })}
            />
            Start the timer and music when a question opens
          </label>
          <label className="setup__option">
            Answer timer
            <select
              value={settings.timerSeconds}
              onChange={(e) => dispatch({ type: 'UPDATE_SETTINGS', settings: { timerSeconds: Number(e.target.value) } })}
            >
              {TIMER_CHOICES.map((s) => (
                <option key={s} value={s}>
                  {s} seconds
                </option>
              ))}
            </select>
          </label>
        </div>

        <button type="submit" className="button button--primary setup__start">
          Start the game
        </button>
      </form>
    </main>
  )
}
