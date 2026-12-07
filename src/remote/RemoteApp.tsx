import { RemoteBoard, RemoteFinished, RemoteSetup } from './RemoteBoard'
import { RemoteQuestion } from './RemoteQuestion'
import { useRemoteParty, type RemoteStatus } from './useRemoteParty'
import './remote.css'

const STATUS_MESSAGES: Readonly<Record<Exclude<RemoteStatus, 'online'>, string>> = {
  connecting: 'Connecting to the game…',
  offline: "Can't reach the game. Check you're on the same Wi-Fi as the TV laptop. Retrying…",
  denied: 'This remote link is no longer valid. On the TV, open Phones and scan the host remote QR again.',
  'no-key': 'Open the host remote from the QR code in the TV’s Phones panel.',
}

/** The host's phone: runs the whole game, with the answers in hand. */
export function RemoteApp() {
  const { status, view, send } = useRemoteParty()

  return (
    <main className="remote">
      <header className="remote__header">
        <h1 className="remote__title">Host remote</h1>
        {view && status === 'online' && (
          <div className="remote__tools">
            <button type="button" className="remote__small" onClick={() => send({ type: 'sound' })} aria-pressed={view.soundOn}>
              {view.soundOn ? 'Sound on' : 'Sound off'}
            </button>
            <button type="button" className="remote__small" onClick={() => send({ type: 'undo' })} disabled={!view.canUndo}>
              Undo
            </button>
          </div>
        )}
      </header>

      {status === 'online' && view?.tvSoundBlocked && (
        <p className="remote__warning" role="alert">
          The TV's sound is blocked by its browser. Click anywhere on the TV screen once to turn it on.
        </p>
      )}

      {status !== 'online' ? (
        <p className="remote__lead" role="status">
          {STATUS_MESSAGES[status]}
        </p>
      ) : !view ? (
        <p className="remote__lead">Waiting for the TV…</p>
      ) : view.phase === 'setup' ? (
        <RemoteSetup view={view} send={send} />
      ) : view.phase === 'finished' ? (
        <RemoteFinished view={view} send={send} />
      ) : view.question ? (
        <RemoteQuestion key={view.question.id} question={view.question} teams={view.teams} send={send} />
      ) : (
        <RemoteBoard view={view} send={send} />
      )}
    </main>
  )
}
