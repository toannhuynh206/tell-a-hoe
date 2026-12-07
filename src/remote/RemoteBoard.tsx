import { standings } from '../game/selectors'
import { teamStyle } from '../game/teams'
import type { RemoteCommand, RemoteView } from '../shared/protocol'

interface Props {
  readonly view: RemoteView
  readonly send: (command: RemoteCommand) => void
}

export function RemoteSetup({ view, send }: Props) {
  return (
    <section className="remote__section" aria-label="Setup">
      <p className="remote__lead">Teams are joining. Names can be set on their phones or the TV.</p>
      <ul className="remote__teams">
        {view.teams.map((t, i) => (
          <li key={t.id} style={teamStyle(i)}>
            {t.name}
          </li>
        ))}
      </ul>
      <button type="button" className="remote__big remote__big--go" onClick={() => send({ type: 'start-game' })}>
        Start the game
      </button>
    </section>
  )
}

export function RemoteFinished({ view, send }: Props) {
  return (
    <section className="remote__section" aria-label="Final scores">
      <ol className="remote__standings">
        {standings(view.teams).map((t) => (
          <li key={t.id} style={teamStyle(view.teams.findIndex((x) => x.id === t.id))}>
            <span>{t.name}</span>
            <span>{t.score.toLocaleString('en-US')}</span>
          </li>
        ))}
      </ol>
      <button type="button" className="remote__big" onClick={() => send({ type: 'resume' })}>
        Back to the board
      </button>
    </section>
  )
}

/** Whose pick it is, and the board to open a present from. */
export function RemoteBoard({ view, send }: Props) {
  return (
    <section className="remote__section" aria-label="Board">
      <div className="remote__pickers" role="group" aria-label="Whose pick">
        {view.teams.map((t, i) => (
          <button
            key={t.id}
            type="button"
            className="remote__picker"
            style={teamStyle(i)}
            aria-pressed={t.id === view.pickerId}
            onClick={() => send({ type: 'set-picker', teamId: t.id })}
          >
            {t.name}
            {t.id === view.pickerId && <span className="remote__picker-tag">picking</span>}
          </button>
        ))}
      </div>

      <div className="remote__board" style={{ gridTemplateColumns: `repeat(${view.board.length}, minmax(0, 1fr))` }}>
        {view.board.map((category) => (
          <div key={category.title} className="remote__column">
            <p className="remote__category">{category.title}</p>
            {category.tiles.map((tile) => (
              <button
                key={tile.id}
                type="button"
                className="remote__tile"
                disabled={tile.used}
                aria-label={`${category.title} for ${tile.value}`}
                onClick={() => send({ type: 'open', questionId: tile.id })}
              >
                {tile.used ? '' : tile.value}
              </button>
            ))}
          </div>
        ))}
      </div>

      <ul className="remote__scores">
        {view.teams.map((t, i) => (
          <li key={t.id} style={teamStyle(i)}>
            {t.name} <strong>{t.score.toLocaleString('en-US')}</strong>
          </li>
        ))}
      </ul>

      {view.bonus.length > 0 && (
        <div className="remote__bonus" role="group" aria-label="Bonus rounds">
          <p className="remote__category">Bonus rounds</p>
          {view.bonus.map((tile) => (
            <button
              key={tile.id}
              type="button"
              className="remote__bonus-tile"
              disabled={tile.used}
              aria-label={`Bonus: ${tile.category} for ${tile.value}`}
              onClick={() => send({ type: 'open', questionId: tile.id })}
            >
              <span>{tile.category}</span>
              <strong>{tile.used ? 'Played ✓' : tile.value}</strong>
            </button>
          ))}
        </div>
      )}

      <button type="button" className="remote__small" onClick={() => send({ type: 'end-game' })}>
        End game
      </button>
    </section>
  )
}
