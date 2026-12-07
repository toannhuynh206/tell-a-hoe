import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { createCommandBus, RemoteBusContext, VideoReportContext, type VideoStatus } from '../../remote/commandBus'
import { YouTubePlayer } from './YouTubePlayer'

type Events = { onReady: () => void; onStateChange: (e: { data: number }) => void; onError: (e: { data: number }) => void }

function fakeYouTube() {
  const calls: string[] = []
  const volumes: number[] = []
  let events: Events | null = null
  let options: { videoId: string; playerVars: Record<string, unknown> } | null = null
  window.YT = {
    Player: class {
      constructor(_el: HTMLElement, opts: { videoId: string; playerVars: Record<string, unknown>; events: Events }) {
        options = opts
        events = opts.events
      }
      playVideo = () => calls.push('play')
      pauseVideo = () => calls.push('pause')
      mute = () => calls.push('mute')
      unMute = () => calls.push('unmute')
      setVolume = (v: number) => volumes.push(v)
      destroy = () => calls.push('destroy')
    } as never,
  }
  return { calls, volumes, fire: () => events!, options: () => options }
}

afterEach(() => {
  delete window.YT
})

async function renderPlayer() {
  const bus = createCommandBus()
  const reports: (VideoStatus | null)[] = []
  const yt = fakeYouTube()
  const utils = render(
    <RemoteBusContext.Provider value={bus}>
      <VideoReportContext.Provider value={(s) => reports.push(s)}>
        <YouTubePlayer video={{ id: 'NrGGIoDL6U4', start: 12 }} />
      </VideoReportContext.Provider>
    </RemoteBusContext.Provider>,
  )
  await act(async () => undefined)
  return { bus, reports, yt, ...utils }
}

describe('YouTubePlayer', () => {
  it('loads the video at its start time and takes play, mute and pause from the remote', async () => {
    const { bus, reports, yt } = await renderPlayer()
    expect(yt.options()).toMatchObject({ videoId: 'NrGGIoDL6U4', playerVars: { start: 12 } })
    act(() => yt.fire().onReady())
    expect(reports.at(-1)).toMatchObject({ ready: true, playing: false })
    expect(screen.getByText('Ready')).toBeInTheDocument()

    act(() => {
      bus.dispatch({ type: 'video', action: 'play' })
    })
    act(() => yt.fire().onStateChange({ data: 1 }))
    expect(reports.at(-1)).toMatchObject({ playing: true })
    expect(screen.queryByText('Ready')).not.toBeInTheDocument()
    act(() => {
      bus.dispatch({ type: 'video', action: 'mute' })
    })
    expect(screen.getByText('Muted')).toBeInTheDocument()
    expect(reports.at(-1)).toMatchObject({ muted: true, playing: true })
    act(() => {
      bus.dispatch({ type: 'video', action: 'pause' })
      bus.dispatch({ type: 'video', action: 'unmute' })
    })
    expect(yt.calls).toEqual(['play', 'mute', 'pause', 'unmute'])
  })

  it('has P and M keys on the laptop', async () => {
    const user = userEvent.setup()
    const { yt } = await renderPlayer()
    act(() => yt.fire().onReady())
    await user.keyboard('p')
    await user.keyboard('m')
    expect(yt.calls).toEqual(['play', 'mute'])
  })

  it('explains videos that refuse to play elsewhere', async () => {
    const { yt, reports } = await renderPlayer()
    act(() => yt.fire().onError({ data: 150 }))
    expect(screen.getByRole('alert')).toHaveTextContent("doesn't allow it to play on other sites")
    expect(reports.at(-1)?.error).toMatch(/other sites/)
  })

  it('cleans up the player and tells the remote when it goes away', async () => {
    const { yt, reports, unmount } = await renderPlayer()
    unmount()
    expect(yt.calls).toContain('destroy')
    expect(reports.at(-1)).toBeNull()
  })

  it('turns the volume up and down from the remote (and - / = on the laptop), within 0 to 100', async () => {
    const user = userEvent.setup()
    const { bus, reports, yt } = await renderPlayer()
    act(() => yt.fire().onReady())
    expect(yt.volumes).toEqual([80])
    expect(reports.at(-1)).toMatchObject({ volume: 80 })
    act(() => {
      bus.dispatch({ type: 'video', action: 'volume-down' })
    })
    act(() => {
      bus.dispatch({ type: 'video', action: 'volume-down' })
    })
    expect(reports.at(-1)).toMatchObject({ volume: 60 })
    await user.keyboard('=')
    expect(yt.volumes).toEqual([80, 70, 60, 70])
    for (let i = 0; i < 5; i += 1) {
      act(() => {
        bus.dispatch({ type: 'video', action: 'volume-up' })
      })
    }
    expect(reports.at(-1)).toMatchObject({ volume: 100 })
  })
})
