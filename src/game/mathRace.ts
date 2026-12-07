/**
 * The Math Race (a Daily Double inside Trivia Crack): every team's fastest math person gets a
 * stream of quick sums. The sums come from the tile's id, so every phone sees the same ones in the
 * same order, and the TV can check any answer without being sent the sum.
 */

export interface RaceProblem {
  /** e.g. "7 × 8". */
  readonly text: string
  readonly answer: number
}

/** A small, fast pseudo-random generator: the same seed always gives the same numbers. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hash(text: string): number {
  let h = 2166136261
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return h >>> 0
}

const between = (rand: () => number, lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1))

/** One sum: adding or subtracting up to 100, times tables up to 12, or a clean division. */
function makeProblem(rand: () => number): RaceProblem {
  const kind = Math.floor(rand() * 4)
  if (kind === 0) {
    const a = between(rand, 6, 60)
    const b = between(rand, 5, 99 - a)
    return { text: `${a} + ${b}`, answer: a + b }
  }
  if (kind === 1) {
    const a = between(rand, 20, 99)
    const b = between(rand, 4, a - 3)
    return { text: `${a} − ${b}`, answer: a - b }
  }
  const x = between(rand, 2, 12)
  const y = between(rand, 2, 12)
  return kind === 2 ? { text: `${x} × ${y}`, answer: x * y } : { text: `${x * y} ÷ ${x}`, answer: y }
}

/** The `index`th sum for this tile (0 is the first). Never the same as the one before it. */
export function raceProblem(seed: string, index: number): RaceProblem {
  const base = hash(seed)
  const problem = makeProblem(mulberry32(base + index * 7919))
  if (index === 0) return problem
  const previous = makeProblem(mulberry32(base + (index - 1) * 7919))
  return problem.text === previous.text ? makeProblem(mulberry32(base + index * 7919 + 1)) : problem
}

export function checkRaceAnswer(seed: string, index: number, typed: string): boolean {
  const trimmed = typed.trim()
  return /^\d{1,4}$/.test(trimmed) && Number(trimmed) === raceProblem(seed, index).answer
}

/** The teams with the most solved (all of them on a tie), or nobody when nobody solved any. */
export function raceWinners(solved: Readonly<Record<string, number>>): string[] {
  const best = Math.max(0, ...Object.values(solved))
  return best === 0 ? [] : Object.keys(solved).filter((teamId) => solved[teamId] === best)
}
