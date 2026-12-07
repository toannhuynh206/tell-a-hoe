import { useContext, useEffect, useRef, useState } from 'react'
import type { YouTubeVideo } from '../../game/youtube'
import { useHotkeys } from '../../hooks/useHotkeys'
import { useRemoteCommands, VideoReportContext, type VideoStatus } from '../../remote/commandBus'
import { loadYouTubeApi, PLAYING, type YTPlayer } from './youtubeApi'
import { clampVolume, DEFAULT_VOLUME, VOLUME_STEP } from './volume'
import './youtube.css'

/** YouTube's error codes, in plain words. */
function describeError(code: number): string {
  if (code === 101 || code === 150) return "This video's owner doesn't allow it to play on other sites. Pick another link."
  if (code === 100) return 'This video is gone or private.'
  return "This video can't play right now."
}

/** Videos are mixed at different levels; the host's last setting carries over to the next video. */
let lastVolume = DEFAULT_VOLUME

const notReady = (): VideoStatus => ({ ready: false, playing: false, muted: false, volume: lastVolume, error: null })

/**
 * A YouTube lyric or karaoke video on the TV. The host plays, mutes and pauses it from the remote
 * (or P / M on the laptop); muting stops the sound while the lyrics keep scrolling.
 */
export function YouTubePlayer({ video }: { video: YouTubeVideo }) {
  const hostRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<YTPlayer | null>(null)
  const [status, setStatus] = useState<VideoStatus>(notReady)
  // Until it first plays, cover YouTube's preview picture and red play button.
  const [started, setStarted] = useState(false)
  const report = useContext(VideoReportContext)

  useEffect(() => {
    report(status)
  }, [report, status])
  useEffect(() => () => report(null), [report])

  useEffect(() => {
    const host = hostRef.current
    if (!host) return undefined
    // YouTube replaces this element with its iframe, so React never touches it directly.
    const target = document.createElement('div')
    host.appendChild(target)
    let cancelled = false
    loadYouTubeApi()
      .then((YT) => {
        if (cancelled) return
        playerRef.current = new YT.Player(target, {
          videoId: video.id,
          // No YouTube controls, keyboard or annotations: the host runs it from the remote.
          playerVars: {
            start: video.start,
            controls: 0,
            disablekb: 1,
            fs: 0,
            iv_load_policy: 3,
            rel: 0,
            playsinline: 1,
            modestbranding: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              playerRef.current?.setVolume(lastVolume)
              setStatus((s) => ({ ...s, ready: true, volume: lastVolume }))
            },
            onStateChange: (e) => {
              if (e.data === PLAYING) setStarted(true)
              setStatus((s) => ({ ...s, playing: e.data === PLAYING }))
            },
            onError: (e) => setStatus((s) => ({ ...s, error: describeError(e.data) })),
          },
        })
      })
      .catch(() => {
        if (!cancelled) setStatus((s) => ({ ...s, error: "YouTube couldn't load. Is the laptop online?" }))
      })
    return () => {
      cancelled = true
      playerRef.current?.destroy()
      playerRef.current = null
      host.replaceChildren()
    }
  }, [video.id, video.start])

  const play = () => playerRef.current?.playVideo()
  const pause = () => playerRef.current?.pauseVideo()
  const setMuted = (muted: boolean) => {
    if (!playerRef.current) return
    if (muted) playerRef.current.mute()
    else playerRef.current.unMute()
    setStatus((s) => ({ ...s, muted }))
  }

  const nudgeVolume = (by: number) => {
    if (!playerRef.current) return
    const volume = clampVolume(status.volume + by)
    playerRef.current.setVolume(volume)
    lastVolume = volume
    setStatus((s) => ({ ...s, volume }))
  }

  useRemoteCommands({
    video: ({ action }) => {
      if (action === 'play') play()
      else if (action === 'pause') pause()
      else if (action === 'volume-down') nudgeVolume(-VOLUME_STEP)
      else if (action === 'volume-up') nudgeVolume(VOLUME_STEP)
      else setMuted(action === 'mute')
    },
  })
  useHotkeys({
    p: () => (status.playing ? pause() : play()),
    m: () => setMuted(!status.muted),
    '-': () => nudgeVolume(-VOLUME_STEP),
    '=': () => nudgeVolume(VOLUME_STEP),
  })

  return (
    <figure className="youtube">
      <div className="youtube__frame">
        <div ref={hostRef} className="youtube__host" />
        {!started && !status.error && (
          <div className="youtube__cover" aria-hidden="true">
            <span>{status.ready ? 'Ready' : 'Loading…'}</span>
          </div>
        )}
      </div>
      {status.error ? (
        <figcaption className="youtube__note youtube__note--error" role="alert">
          {status.error}
        </figcaption>
      ) : status.muted ? (
        <figcaption className="youtube__note">Muted</figcaption>
      ) : null}
    </figure>
  )
}
