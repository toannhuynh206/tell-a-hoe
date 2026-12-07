import { bell, jingle, kick, noteHz, tone, whoosh } from './engine'

// Semitone offsets from A4, named so the melodies below read like sheet music.
const C5 = 3
const D5 = 5
const E5 = 7
const G5 = 10
const C6 = 15
const E6 = 19
const G6 = 22
const C7 = 27

const POINT_STEP = 100

/** A tile opens: a quick jingle and a rising pair of bells. */
export function playOpen(): void {
  jingle(0, 3, 0.12)
  bell(noteHz(G5), 0.02, 0.8, 0.18)
  bell(noteHz(C6), 0.1, 1, 0.2)
}

export function playReveal(): void {
  bell(noteHz(E6), 0, 1.4, 0.22)
  bell(noteHz(G6), 0.08, 1.4, 0.16)
}

/** Points scored. Bigger questions get a longer arpeggio and more sleigh bells. */
export function playCorrect(value: number): void {
  const steps = [C6, E6, G6, C7, E6 + 12, G6 + 12]
  const count = Math.min(steps.length, 2 + Math.round(value / POINT_STEP))
  steps.slice(0, count).forEach((semitone, i) => bell(noteHz(semitone), i * 0.09, 1.3, 0.26))
  jingle(0.05, 4 + count, 0.16)
}

/** A gentle "uh-oh": two low bells falling a minor third, with a soft thump like a step in snow. */
export function playWrong(): void {
  bell(noteHz(7), 0, 0.8, 0.22)
  bell(noteHz(4), 0.2, 1.1, 0.22)
  tone(noteHz(-21), 0.2, 0.2, { type: 'sine', volume: 0.16, slideTo: noteHz(-27) })
}

/** A team locked in a typed answer. */
export function playLockIn(): void {
  bell(noteHz(G6), 0, 0.5, 0.14)
}

/**
 * One sledder slides down the hill: a swoosh and sleigh bells for the whole slide, then a sting
 * as it stops that grows with the answer (a full flourish for a Double Black).
 */
export function playSlide(points: number, seconds: number): void {
  whoosh(0, seconds, 0.22)
  jingle(0, Math.max(2, Math.round(seconds * 6)), 0.06)
  const sting = points >= 100 ? [C6, E6, G6, C7] : points >= 85 ? [E6, G6] : points >= 30 ? [G6] : [E6]
  sting.forEach((note, i) => bell(noteHz(note), seconds + i * 0.09, 1.2, points >= 100 ? 0.26 : 0.18))
}

/** A sled tumbles into the snow. */
export function playWipeout(): void {
  tone(noteHz(-24), 0, 0.25, { type: 'triangle', volume: 0.3, slideTo: noteHz(-30) })
  whoosh(0.05, 0.4, 0.15)
}

/** A prize-wheel spin: a click as each peg passes the pointer (`clicks`, in seconds), then a bell. */
export function playWheel(clicks: readonly number[], seconds: number): void {
  for (const at of clicks) bell(noteHz(C7), at, 0.08, 0.06)
  bell(noteHz(G6), seconds, 1.2, 0.24)
  bell(noteHz(C7), seconds + 0.12, 1.2, 0.2)
}

/** Climbing the Math Ladder: a bright pop that rises with the rung, plus extra sparkle every 5. */
export function playClimb(rung: number): void {
  const pitch = G5 + Math.min(rung, 24)
  tone(noteHz(pitch - 12), 0, 0.09, { type: 'square', volume: 0.08, slideTo: noteHz(pitch) })
  bell(noteHz(pitch + 12), 0.04, 0.5, 0.2)
  const sparkle = 1 + Math.floor(rung / 5)
  for (let i = 0; i < sparkle; i += 1) bell(noteHz(pitch + 19 + i * 5), 0.08 + i * 0.05, 0.4, 0.08)
}

/** Slipping down a rung: a cartoon "bwoop" that slides down, landing with a thud. */
export function playSlip(): void {
  tone(noteHz(E5), 0, 0.32, { type: 'triangle', volume: 0.22, slideTo: noteHz(E5 - 14) })
  kick(0.3, 0.25)
}

export function playTick(): void {
  bell(noteHz(C7), 0, 0.15, 0.08)
}

export function playTimeUp(): void {
  tone(noteHz(-5), 0, 0.7, { type: 'square', volume: 0.12 })
  tone(noteHz(-1), 0, 0.7, { type: 'square', volume: 0.08 })
}

/** Winner fanfare: the opening of "Jingle Bells" (public domain, 1857) on bells. */
export function playFanfare(): void {
  const beat = 0.2
  const melody: readonly [number, number][] = [
    [E5, 1], [E5, 1], [E5, 2],
    [E5, 1], [E5, 1], [E5, 2],
    [E5, 1], [G5, 1], [C5, 1.5], [D5, 0.5], [E5, 4],
  ]
  melody.reduce((time, [semitone, beats]) => {
    bell(noteHz(semitone + 12), time, 0.9, 0.26)
    return time + beats * beat
  }, 0)
  jingle(0, 24, 0.12)
}
