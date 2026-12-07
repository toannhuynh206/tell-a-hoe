import { teamStyle } from '../game/teams'
import type { ScoreEvent, Team } from '../game/types'
import { Wordmark } from './Wordmark'
import './TopBar.css'

interface Props {
  readonly teams: readonly Team[]
  readonly lastEvent: ScoreEvent | undefined
  readonly soundOn: boolean
  readonly editing: boolean
  readonly remaining: number
  readonly pickerId: string
  readonly onSetPicker: (teamId: string) => void
  readonly onToggleSound: () => void
  readonly onUndo: () => void
  readonly onToggleEditing: () => void
  readonly onShowJoin: () => void
  readonly onEndGame: () => void
}

function describeUndo(event: ScoreEvent | undefined, teams: readonly Team[]): string {
  if (!event) return 'Nothing to undo'
  if (event.kind === 'nobody') return 'Undo "nobody got it" and put the present back'
  const name = teams.find((t) => t.id === event.teamId)?.name ?? 'team'
  const sign = event.delta > 0 ? '+' : ''
  return `Undo ${sign}${event.delta} for ${name}`
}

export function TopBar(props: Props) {
  const { teams, lastEvent, soundOn, editing, remaining, onToggleSound, onUndo, onToggleEditing, onShowJoin, onEndGame } = props
  const pickerIndex = teams.findIndex((t) => t.id === props.pickerId)
  const nextPicker = teams[(pickerIndex + 1) % teams.length]
  return (
    <header className="topbar">
      <Wordmark size="small" />
      <button
        type="button"
        className="topbar__picker"
        style={teamStyle(pickerIndex)}
        onClick={() => props.onSetPicker(nextPicker.id)}
        title={`Give the pick to ${nextPicker.name}`}
      >
        {teams[pickerIndex]?.name}'s pick
      </button>
      <p className="topbar__remaining">
        {remaining} {remaining === 1 ? 'present' : 'presents'} left
      </p>
      <nav className="topbar__actions" aria-label="Host controls">
        <button type="button" className="button button--ghost" onClick={onShowJoin}>
          Phones
        </button>
        <button type="button" className="button button--ghost" onClick={onToggleSound} aria-pressed={soundOn}>
          {soundOn ? 'Sound on' : 'Sound off'}
        </button>
        <button
          type="button"
          className="button button--ghost"
          onClick={onUndo}
          disabled={!lastEvent}
          title={describeUndo(lastEvent, teams)}
        >
          Undo
        </button>
        <button type="button" className="button button--ghost" onClick={onToggleEditing} aria-pressed={editing}>
          {editing ? 'Done editing' : 'Edit scores'}
        </button>
        <button type="button" className="button button--ghost" onClick={onEndGame}>
          End game
        </button>
      </nav>
    </header>
  )
}
