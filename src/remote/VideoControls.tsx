import type { RemoteCommand, RemoteView } from '../shared/protocol'

type TurnVideo = NonNullable<NonNullable<NonNullable<NonNullable<RemoteView['question']>['bars']>['turn']>['video']>

/** Play, mute (sound off, lyrics keep going), pause. */
export function VideoControls({ video, send }: { video: TurnVideo | null; send: (command: RemoteCommand) => void }) {
  if (video?.error) return <p className="remote__warning">{video.error}</p>
  if (!video?.ready) return <p className="remote__meta">Loading the video on the TV…</p>
  return (
    <div className="remote__video" role="group" aria-label="Video">
      <button type="button" className="remote__big remote__big--go" disabled={video.playing} onClick={() => send({ type: 'video', action: 'play' })}>
        Play
      </button>
      <button
        type="button"
        className="remote__big"
        aria-pressed={video.muted}
        onClick={() => send({ type: 'video', action: video.muted ? 'unmute' : 'mute' })}
      >
        {video.muted ? 'Unmute' : 'Mute'}
      </button>
      <button type="button" className="remote__big remote__big--no" disabled={!video.playing} onClick={() => send({ type: 'video', action: 'pause' })}>
        Pause
      </button>
      <div className="remote__volume" role="group" aria-label="Video volume">
        <button
          type="button"
          className="remote__big"
          aria-label="Volume down"
          disabled={video.volume <= 0}
          onClick={() => send({ type: 'video', action: 'volume-down' })}
        >
          −
        </button>
        <span className="remote__volume-level" aria-live="polite">
          Volume {video.volume}%
        </span>
        <button
          type="button"
          className="remote__big"
          aria-label="Volume up"
          disabled={video.volume >= 100}
          onClick={() => send({ type: 'video', action: 'volume-up' })}
        >
          +
        </button>
      </div>
    </div>
  )
}
