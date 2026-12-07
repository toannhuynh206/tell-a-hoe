import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** Minimal stand-in for the Web Audio graph that records what gets created. */
class FakeParam {
  value = 0
  setValueAtTime = vi.fn()
  exponentialRampToValueAtTime = vi.fn()
}

class FakeNode {
  gain = new FakeParam()
  frequency = new FakeParam()
  type = ''
  buffer: unknown = null
  connect = vi.fn((next: FakeNode) => next)
  start = vi.fn()
  stop = vi.fn()
}

class FakeAudioContext {
  static instances: FakeAudioContext[] = []
  currentTime = 0
  sampleRate = 8000
  state = 'suspended'
  destination = new FakeNode()
  created = { oscillators: 0, sources: 0 }
  resume = vi.fn(async () => {
    this.state = 'running'
  })
  constructor() {
    FakeAudioContext.instances.push(this)
  }
  createGain = () => new FakeNode()
  createBiquadFilter = () => new FakeNode()
  createOscillator = () => {
    this.created.oscillators += 1
    return new FakeNode()
  }
  createBufferSource = () => {
    this.created.sources += 1
    return new FakeNode()
  }
  createBuffer = (_channels: number, length: number) => ({ getChannelData: () => new Float32Array(length) })
}

async function loadAudio() {
  vi.resetModules()
  const engine = await import('./engine')
  const sounds = await import('./sounds')
  return { engine, sounds }
}

const ctx = () => FakeAudioContext.instances[0]

beforeEach(() => {
  FakeAudioContext.instances = []
  vi.stubGlobal('AudioContext', FakeAudioContext)
})

afterEach(() => vi.unstubAllGlobals())

describe('sound effects', () => {
  it('creates one shared context lazily and resumes it', async () => {
    const { sounds } = await loadAudio()
    expect(FakeAudioContext.instances).toHaveLength(0)
    sounds.playOpen()
    sounds.playReveal()
    expect(FakeAudioContext.instances).toHaveLength(1)
    expect(ctx().resume).toHaveBeenCalled()
  })

  it.each(['playOpen', 'playReveal', 'playWrong', 'playTick', 'playTimeUp', 'playFanfare', 'playLockIn', 'playWipeout', 'playSlip'] as const)(
    '%s produces sound',
    async (name) => {
      const { sounds } = await loadAudio()
      sounds[name]()
      expect(ctx().created.oscillators + ctx().created.sources).toBeGreaterThan(0)
    },
  )

  it('plays a longer arpeggio for bigger point values', async () => {
    const { sounds } = await loadAudio()
    sounds.playCorrect(100)
    const small = ctx().created.oscillators
    sounds.playCorrect(400)
    const large = ctx().created.oscillators - small
    expect(large).toBeGreaterThan(small)
  })

  it('plays a slide with a bigger sting for rarer trails', async () => {
    const { sounds } = await loadAudio()
    sounds.playSlide(10, 1.5)
    const gentle = ctx().created.oscillators
    sounds.playSlide(100, 4)
    expect(ctx().created.oscillators - gentle).toBeGreaterThan(gentle)
    expect(ctx().created.sources).toBeGreaterThan(4)
  })

  it('plays a climb that sparkles more the higher the rung', async () => {
    const { sounds } = await loadAudio()
    sounds.playClimb(1)
    const low = ctx().created.oscillators
    expect(low).toBeGreaterThan(0)
    sounds.playClimb(12)
    expect(ctx().created.oscillators - low).toBeGreaterThan(low)
  })

  it('plays a wheel spin: many clicks, then a bell', async () => {
    const { sounds } = await loadAudio()
    sounds.playWheel(Array.from({ length: 34 }, (_, i) => i * 0.1), 5)
    expect(ctx().created.oscillators).toBeGreaterThan(30)
  })

  it('stays silent when sound is turned off', async () => {
    const { engine, sounds } = await loadAudio()
    engine.setSoundEnabled(false)
    sounds.playFanfare()
    expect(FakeAudioContext.instances).toHaveLength(0)
  })

  it('is a no-op when the browser has no Web Audio', async () => {
    vi.stubGlobal('AudioContext', undefined)
    const { sounds } = await loadAudio()
    expect(() => sounds.playCorrect(200)).not.toThrow()
  })

  it('recovers if creating the context throws', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          throw new Error('blocked')
        }
      },
    )
    const { engine } = await loadAudio()
    expect(engine.getAudio()).toBeNull()
  })

  it('converts semitones to frequency', async () => {
    const { engine } = await loadAudio()
    expect(engine.noteHz(0)).toBe(440)
    expect(engine.noteHz(12)).toBe(880)
  })
})

describe('unlocking audio', () => {
  it('reports blocked until a click resumes the context', async () => {
    const { engine } = await loadAudio()
    expect(engine.isAudioRunning()).toBe(false)
    expect(await engine.unlockAudio()).toBe(true)
    expect(engine.isAudioRunning()).toBe(true)
  })

  it('unlocks even while game sound is switched off, so turning it back on just works', async () => {
    const { engine } = await loadAudio()
    engine.setSoundEnabled(false)
    expect(await engine.unlockAudio()).toBe(true)
    expect(engine.getAudio()).toBeNull()
  })

  it('reports failure when the browser refuses or has no audio', async () => {
    vi.stubGlobal(
      'AudioContext',
      class extends FakeAudioContext {
        resume = vi.fn(async () => {
          throw new Error('not allowed')
        })
      },
    )
    const { engine } = await loadAudio()
    expect(await engine.unlockAudio()).toBe(false)

    vi.stubGlobal('AudioContext', undefined)
    const fresh = await loadAudio()
    expect(await fresh.engine.unlockAudio()).toBe(false)
  })
})
