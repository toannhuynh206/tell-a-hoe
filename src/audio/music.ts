/**
 * Background music, built on "Carol of the Bells" (Mykola Leontovych's "Shchedryk", 1916, public
 * domain). Its four-note bell figure loops over a descending bass. Two tracks share one player:
 * - thinking: a calm, steady version for questions;
 * - race: a fast, driving version with drums and a pumping bass, for the Math Ladder.
 * Notes are scheduled a moment ahead so timing stays steady.
 */
import { bell, getAudio, jingle, kick, noteHz, snare, tone } from './engine'

type TrackName = 'thinking' | 'race'

interface Track {
  readonly eighthSeconds: number
  readonly playStep: (index: number, at: number) => void
}

const EIGHTHS_PER_BAR = 6
const LOOKAHEAD_SECONDS = 0.3
const SCHEDULE_EVERY_MS = 60
const BARS_PER_PHRASE = 8

// Semitones from A4. The bell figure is Bb A Bb G in 3/4 (quarter, eighth, eighth, quarter).
const FIGURE: readonly (number | null)[] = [13, null, 12, 13, 10, null]
// G, F, Eb, D in the bass, two bars each.
const BASS: readonly number[] = [-26, -28, -30, -31]
// A descending high line (D C Bb A) that joins in on the second half of every eight bars.
const HIGH: readonly number[] = [17, 15, 13, 12]

const barOf = (index: number) => Math.floor(index / EIGHTHS_PER_BAR)
const bassOf = (bar: number) => BASS[Math.floor(bar / 2) % BASS.length]
const inSecondHalf = (bar: number) => bar % BARS_PER_PHRASE >= BARS_PER_PHRASE / 2

const THINKING: Track = {
  eighthSeconds: 0.22,
  playStep(index, at) {
    const bar = barOf(index)
    const position = index % EIGHTHS_PER_BAR
    const note = FIGURE[position]
    if (note !== null) bell(noteHz(note), at, 0.55, 0.1)
    if (position !== 0) return
    tone(noteHz(bassOf(bar)), at, THINKING.eighthSeconds * 5, { type: 'triangle', volume: 0.1 })
    jingle(at, 1, 0.035)
    if (inSecondHalf(bar)) bell(noteHz(HIGH[bar % HIGH.length]), at, 1.3, 0.07)
  },
}

/** The race: every eighth is a bell, the bass pumps in octaves, and a kick-snare beat drives it. */
const RACE: Track = {
  eighthSeconds: 0.14,
  playStep(index, at) {
    const bar = barOf(index)
    const position = index % EIGHTHS_PER_BAR
    const note = FIGURE[position] ?? FIGURE[position - 1]
    if (note !== null && note !== undefined) bell(noteHz(note), at, 0.4, position % 2 === 0 ? 0.13 : 0.08)
    const bass = bassOf(bar)
    tone(noteHz(position % 2 === 0 ? bass : bass + 12), at, RACE.eighthSeconds * 0.9, { type: 'sawtooth', volume: 0.07 })
    if (position === 0 || position === 4) kick(at)
    if (position === 2) snare(at)
    jingle(at, 1, position % 2 === 0 ? 0.05 : 0.03)
    if (position === 0 && inSecondHalf(bar)) {
      bell(noteHz(HIGH[bar % HIGH.length]), at, 0.9, 0.1)
      bell(noteHz(HIGH[bar % HIGH.length] + 12), at, 0.6, 0.05)
    }
  },
}

const TRACKS: Readonly<Record<TrackName, Track>> = { thinking: THINKING, race: RACE }

let scheduler: ReturnType<typeof setInterval> | null = null
let playing: TrackName | null = null
let nextNoteAt = 0
let step = 0

function stopAll(): void {
  if (scheduler !== null) clearInterval(scheduler)
  scheduler = null
  playing = null
}

function schedule(): void {
  const audio = getAudio()
  if (!audio || playing === null) {
    stopAll()
    return
  }
  const track = TRACKS[playing]
  const now = audio.ctx.currentTime
  while (nextNoteAt < now + LOOKAHEAD_SECONDS) {
    track.playStep(step, Math.max(0, nextNoteAt - now))
    nextNoteAt += track.eighthSeconds
    step += 1
  }
}

/** Starts a track, taking over from any other that's playing. */
function start(name: TrackName): void {
  if (playing === name) return
  const audio = getAudio()
  if (!audio) return
  stopAll()
  playing = name
  nextNoteAt = audio.ctx.currentTime + 0.05
  step = 0
  schedule()
  scheduler = setInterval(schedule, SCHEDULE_EVERY_MS)
}

/** Stops a track, but only if it's still the one playing (so a newer track isn't cut off). */
function stop(name: TrackName): void {
  if (playing === name) stopAll()
}

export const startThinkingMusic = (): void => start('thinking')
export const stopThinkingMusic = (): void => stop('thinking')
export const startRaceMusic = (): void => start('race')
export const stopRaceMusic = (): void => stop('race')
export const isMusicPlaying = (): boolean => scheduler !== null
/** Stops whatever is playing. */
export const stopMusic = (): void => stopAll()
