/**
 * Tiny Web Audio synth. Every sound in the game is generated here, so there are no audio
 * files to load. All functions are safe no-ops when audio isn't available (tests, old browsers).
 */

type AudioContextCtor = typeof AudioContext

let context: AudioContext | null = null
let master: GainNode | null = null
let enabled = true

const MASTER_VOLUME = 0.55

function getContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor }
  return w.AudioContext ?? w.webkitAudioContext ?? null
}

/** Creates the shared context on first use. Browsers keep it suspended until the page gets a click or key. */
function ensureContext(): { ctx: AudioContext; out: GainNode } | null {
  const Ctor = getContextCtor()
  if (!Ctor) return null
  try {
    if (!context) {
      context = new Ctor()
      master = context.createGain()
      master.gain.value = MASTER_VOLUME
      master.connect(context.destination)
    }
    return master ? { ctx: context, out: master } : null
  } catch (error) {
    console.warn('Audio is unavailable; continuing without sound.', error)
    return null
  }
}

/** The context for playing a sound, or null when game sound is off or unavailable. */
export function getAudio(): { ctx: AudioContext; out: GainNode } | null {
  if (!enabled) return null
  const audio = ensureContext()
  if (audio && audio.ctx.state === 'suspended') void audio.ctx.resume().catch(() => undefined)
  return audio
}

/**
 * Call from a click or key press: browsers only let a page start sound after the person has
 * interacted with it. Resolves true once sound can play.
 */
export async function unlockAudio(): Promise<boolean> {
  const audio = ensureContext()
  if (!audio) return false
  try {
    await audio.ctx.resume()
    return audio.ctx.state === 'running'
  } catch {
    return false
  }
}

export const isAudioRunning = (): boolean => context?.state === 'running'

export function setSoundEnabled(on: boolean): void {
  enabled = on
}

export const noteHz = (semitonesFromA4: number): number => 440 * 2 ** (semitonesFromA4 / 12)

/** Glockenspiel-ish bell: a few inharmonic partials with a fast exponential decay. */
export function bell(freq: number, at: number, duration = 1.2, volume = 0.3): void {
  const audio = getAudio()
  if (!audio) return
  const { ctx, out } = audio
  const start = ctx.currentTime + at
  const partials: readonly [number, number][] = [
    [1, 1],
    [2.76, 0.4],
    [5.4, 0.18],
  ]
  for (const [ratio, level] of partials) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = freq * ratio
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(volume * level, start + 0.005)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration / ratio)
    osc.connect(gain).connect(out)
    osc.start(start)
    osc.stop(start + duration)
  }
}

/** Simple shaped tone for buzzers and horns. */
export function tone(
  freq: number,
  at: number,
  duration: number,
  { type = 'sawtooth', volume = 0.2, slideTo }: { type?: OscillatorType; volume?: number; slideTo?: number } = {},
): void {
  const audio = getAudio()
  if (!audio) return
  const { ctx, out } = audio
  const start = ctx.currentTime + at
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  const filter = ctx.createBiquadFilter()
  osc.type = type
  osc.frequency.setValueAtTime(freq, start)
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + duration)
  filter.type = 'lowpass'
  filter.frequency.value = 1800
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.02)
  gain.gain.setValueAtTime(volume, start + duration * 0.7)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
  osc.connect(filter).connect(gain).connect(out)
  osc.start(start)
  osc.stop(start + duration + 0.05)
}

/** Sleigh-bell jingle: short bursts of high-passed noise. */
export function jingle(at: number, shakes = 4, volume = 0.18): void {
  const audio = getAudio()
  if (!audio) return
  const { ctx, out } = audio
  const length = Math.floor(ctx.sampleRate * 0.09)
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < length; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3
  }
  for (let i = 0; i < shakes; i += 1) {
    const start = ctx.currentTime + at + i * 0.075
    const src = ctx.createBufferSource()
    const filter = ctx.createBiquadFilter()
    const gain = ctx.createGain()
    src.buffer = buffer
    filter.type = 'highpass'
    filter.frequency.value = 6500
    gain.gain.value = volume * (i % 2 === 0 ? 1 : 0.7)
    src.connect(filter).connect(gain).connect(out)
    src.start(start)
  }
}

/** Snowy swoosh: noise through a band-pass filter that sweeps down, like a sled carving downhill. */
export function whoosh(at: number, duration = 1.1, volume = 0.22): void {
  const audio = getAudio()
  if (!audio) return
  const { ctx, out } = audio
  const start = ctx.currentTime + at
  const length = Math.floor(ctx.sampleRate * duration)
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1
  const src = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  const gain = ctx.createGain()
  src.buffer = buffer
  filter.type = 'bandpass'
  filter.frequency.setValueAtTime(2400, start)
  filter.frequency.exponentialRampToValueAtTime(380, start + duration)
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(volume, start + duration * 0.25)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
  src.connect(filter).connect(gain).connect(out)
  src.start(start)
}

/** A kick drum: a low sine that drops fast. */
export function kick(at: number, volume = 0.35): void {
  tone(150, at, 0.16, { type: 'sine', volume, slideTo: 45 })
}

/** A snare/clap: a short burst of noise through a band-pass, with a fast decay. */
export function snare(at: number, volume = 0.16): void {
  const audio = getAudio()
  if (!audio) return
  const { ctx, out } = audio
  const start = ctx.currentTime + at
  const length = Math.floor(ctx.sampleRate * 0.16)
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2
  const src = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  const gain = ctx.createGain()
  src.buffer = buffer
  filter.type = 'bandpass'
  filter.frequency.value = 1900
  gain.gain.value = volume
  src.connect(filter).connect(gain).connect(out)
  src.start(start)
}
