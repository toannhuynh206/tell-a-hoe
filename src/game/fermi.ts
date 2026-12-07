const SUFFIX_MULTIPLIERS: Readonly<Record<string, number>> = {
  k: 1e3,
  m: 1e6,
  b: 1e9,
  t: 1e12,
}

const GUESS_PATTERN = /^(-?\d+(?:\.\d+)?(?:e\d+)?)([kmbt])?$/i
const TIE_EPSILON = 1e-9

/** Parses a typed estimate such as "1,200", "3.5k" or "2m". Returns null if it isn't a number. */
export function parseGuess(raw: string): number | null {
  const cleaned = raw.trim().replace(/,/g, '').toLowerCase()
  const match = GUESS_PATTERN.exec(cleaned)
  if (!match) return null
  const base = Number(match[1])
  const multiplier = match[2] ? SUFFIX_MULTIPLIERS[match[2]] : 1
  const value = base * multiplier
  return Number.isFinite(value) ? value : null
}

/**
 * How far off a guess is, in orders of magnitude. Fermi estimates are judged on a log
 * scale, so guessing 10x too high is as wrong as guessing 10x too low.
 */
export function orderOfMagnitudeError(guess: number, answer: number): number {
  if (guess <= 0 || answer <= 0) return Math.abs(guess - answer)
  return Math.abs(Math.log10(guess / answer))
}

/** Team ids whose guesses are closest to the answer (several if tied). */
export function findClosestTeams(guesses: Readonly<Record<string, number | null>>, answer: number): string[] {
  const scored = Object.entries(guesses)
    .filter((entry): entry is [string, number] => entry[1] !== null)
    .map(([teamId, guess]) => ({ teamId, error: orderOfMagnitudeError(guess, answer) }))

  if (scored.length === 0) return []
  const best = Math.min(...scored.map((s) => s.error))
  return scored.filter((s) => s.error - best < TIE_EPSILON).map((s) => s.teamId)
}

/** Describes how far off a guess was, e.g. "3.2× too high". */
export function describeMiss(guess: number, answer: number): string {
  if (guess === answer) return 'Exact!'
  if (guess <= 0) return 'Not a real estimate'
  const ratio = 10 ** orderOfMagnitudeError(guess, answer)
  const rounded = ratio < 10 ? ratio.toFixed(1) : Math.round(ratio).toLocaleString('en-US')
  return `${rounded}× too ${guess > answer ? 'high' : 'low'}`
}
