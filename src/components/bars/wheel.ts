/** Wheel geometry: segments clockwise from the top, with the pointer at the top. Pure, for testing. */

const FULL_TURNS = 5

/** How far to rotate (degrees, clockwise) so segment `index` of `count` stops under the pointer. */
export function landingRotation(index: number, count: number, jitter = 0.5): number {
  const size = 360 / count
  const offset = size * (0.15 + 0.7 * Math.min(1, Math.max(0, jitter)))
  return FULL_TURNS * 360 - (index * size + offset)
}

/** SVG path for one wedge of a circle centered at (0,0). */
export function wedgePath(index: number, count: number, radius: number): string {
  if (count === 1) return `M 0 ${-radius} A ${radius} ${radius} 0 1 1 -0.01 ${-radius} Z`
  const angle = (deg: number) => ((deg - 90) * Math.PI) / 180
  const a0 = angle((index * 360) / count)
  const a1 = angle(((index + 1) * 360) / count)
  const p = (a: number) => `${(radius * Math.cos(a)).toFixed(2)} ${(radius * Math.sin(a)).toFixed(2)}`
  const large = 360 / count > 180 ? 1 : 0
  return `M 0 0 L ${p(a0)} A ${radius} ${radius} 0 ${large} 1 ${p(a1)} Z`
}


/** A fair random pick from the songs still on the wheel. */
export const pickRandom = <T,>(options: readonly T[], random: () => number = Math.random): T =>
  options[Math.min(options.length - 1, Math.floor(random() * options.length))]

/** The spin's slowdown: ease-out cubic. The CSS curve below draws the same shape. */
export const SPIN_EASING_CSS = 'cubic-bezier(0.33, 1, 0.68, 1)'
const easeOutCubicInverse = (progress: number): number => 1 - Math.cbrt(1 - progress)

/** Degrees between the wheel's pegs; each one passing the pointer makes a click. */
export const PEG_DEGREES = 30

/**
 * When (seconds from the start) each peg passes the pointer during a spin of `totalDegrees`, so
 * the clicks slow down exactly as the wheel does.
 */
export function pegTimes(totalDegrees: number, seconds: number, every = PEG_DEGREES): number[] {
  const pegs = Math.floor(totalDegrees / every)
  return Array.from({ length: pegs }, (_, i) => seconds * easeOutCubicInverse(((i + 1) * every) / totalDegrees))
}
