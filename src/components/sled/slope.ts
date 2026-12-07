/** Geometry for the Sled Run mountain, in SVG viewBox units. Pure, so it's easy to test. */

export const VIEW = { width: 1000, height: 400 } as const
export const SUMMIT = { x: 90, y: 72 } as const
export const BASE = { x: 880, y: 318 } as const

/** Vertical gap between the three sled lanes, so sledders at the same spot don't overlap. */
export const LANE_GAP = 34

const SAMPLES = 48
const SLOPE_EPSILON = 0.002

/** How far down the hill (0–1) at a point along it: steep at the top, easing out toward the lodge. */
const drop = (t: number) => 0.88 * (1 - (1 - t) ** 1.6) + 0.12 * t

const clamp01 = (t: number) => Math.min(1, Math.max(0, t))

export interface SlopePoint {
  readonly x: number
  readonly y: number
  /** Degrees; how steeply the hill tilts here (positive = downhill to the right). */
  readonly angle: number
}

function rawPoint(t: number) {
  return {
    x: SUMMIT.x + (BASE.x - SUMMIT.x) * t,
    y: SUMMIT.y + (BASE.y - SUMMIT.y) * drop(t),
  }
}

/** A point on the slope surface, `t` = 0 at the summit and 1 at the base. */
export function pointAt(t: number): SlopePoint {
  const c = clamp01(t)
  const here = rawPoint(c)
  const a = rawPoint(Math.max(0, c - SLOPE_EPSILON))
  const b = rawPoint(Math.min(1, c + SLOPE_EPSILON))
  const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
  return { ...here, angle }
}

const fmt = (n: number) => Number(n.toFixed(1))

/** The slope surface as an SVG path, summit to base. */
export function slopeLine(): string {
  const points = Array.from({ length: SAMPLES + 1 }, (_, i) => rawPoint(i / SAMPLES))
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${fmt(p.x)} ${fmt(p.y)}`).join(' ')
}

/** The snowy body of the mountain: the slope, a flat run-out at the lodge, and everything below. */
export function snowShape(): string {
  const backside = `M 0 ${VIEW.height} L 0 ${SUMMIT.y + 170} Q ${SUMMIT.x * 0.35} ${SUMMIT.y + 30} ${SUMMIT.x} ${SUMMIT.y}`
  return `${backside} ${slopeLine().replace(/^M [\d.]+ [\d.]+/, '')} L ${VIEW.width} ${BASE.y} L ${VIEW.width} ${VIEW.height} Z`
}
