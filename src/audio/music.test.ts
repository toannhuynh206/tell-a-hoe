import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

class FakeNode {
  gain = { value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }
  frequency = { value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }
  type = ''
  buffer: unknown = null
  connect = vi.fn((next: FakeNode) => next)
  start = vi.fn()
  stop = vi.fn()
}

/** An audio clock that follows the (fake) wall clock, so the scheduler sees time pass. */
class FakeAudioContext {
  static notes = 0
  readonly t0 = Date.now()
  sampleRate = 8000
  state = 'running'
  destination = new FakeNode()
  get currentTime() {
    return (Date.now() - this.t0) / 1000
  }
  resume = vi.fn()
  createGain = () => new FakeNode()
  createBiquadFilter = () => new FakeNode()
  createOscillator = () => {
    FakeAudioContext.notes += 1
    return new FakeNode()
  }
  createBufferSource = () => new FakeNode()
  createBuffer = (_c: number, length: number) => ({ getChannelData: () => new Float32Array(length) })
}

async function loadMusic() {
  vi.resetModules()
  const engine = await import('./engine')
  const music = await import('./music')
  return { engine, music }
}

beforeEach(() => {
  vi.useFakeTimers()
  FakeAudioContext.notes = 0
  vi.stubGlobal('AudioContext', FakeAudioContext)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('thinking music', () => {
  it('keeps scheduling notes while playing, and stops cleanly', async () => {
    const { music } = await loadMusic()
    music.startThinkingMusic()
    expect(music.isMusicPlaying()).toBe(true)
    vi.advanceTimersByTime(3000)
    const played = FakeAudioContext.notes
    expect(played).toBeGreaterThan(10)

    music.stopThinkingMusic()
    expect(music.isMusicPlaying()).toBe(false)
    vi.advanceTimersByTime(3000)
    expect(FakeAudioContext.notes).toBe(played)
  })

  it('ignores a second start while already playing', async () => {
    const { music } = await loadMusic()
    music.startThinkingMusic()
    music.startThinkingMusic()
    vi.advanceTimersByTime(1000)
    const once = FakeAudioContext.notes
    music.stopThinkingMusic()

    const fresh = await loadMusic()
    FakeAudioContext.notes = 0
    fresh.music.startThinkingMusic()
    vi.advanceTimersByTime(1000)
    expect(FakeAudioContext.notes).toBe(once)
    fresh.music.stopThinkingMusic()
  })

  it('stays silent with sound off, and stops if sound is turned off mid-song', async () => {
    const { engine, music } = await loadMusic()
    engine.setSoundEnabled(false)
    music.startThinkingMusic()
    expect(music.isMusicPlaying()).toBe(false)

    engine.setSoundEnabled(true)
    music.startThinkingMusic()
    engine.setSoundEnabled(false)
    vi.advanceTimersByTime(500)
    expect(music.isMusicPlaying()).toBe(false)
  })
})

describe('race music', () => {
  it('drives harder than the thinking music: more notes in the same time', async () => {
    const { music } = await loadMusic()
    music.startThinkingMusic()
    vi.advanceTimersByTime(3000)
    const calm = FakeAudioContext.notes
    music.stopThinkingMusic()

    FakeAudioContext.notes = 0
    music.startRaceMusic()
    vi.advanceTimersByTime(3000)
    expect(FakeAudioContext.notes).toBeGreaterThan(calm)
    music.stopRaceMusic()
    expect(music.isMusicPlaying()).toBe(false)
  })

  it('takes over from the thinking music, and stopping the old track leaves it playing', async () => {
    const { music } = await loadMusic()
    music.startThinkingMusic()
    music.startRaceMusic()
    music.stopThinkingMusic()
    expect(music.isMusicPlaying()).toBe(true)
    music.stopRaceMusic()
    expect(music.isMusicPlaying()).toBe(false)
  })
})
