export type LabelSide = 'above' | 'below' | 'left' | 'right'

interface Point {
  readonly x: number
  readonly y: number
}

/** Below this, the lines in and out of a stop roughly cancel: the route passes straight through. */
const STRAIGHT_THROUGH = 0.5

function towards(from: Point, to: Point): Point {
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1
  return { x: (to.x - from.x) / length, y: (to.y - from.y) / length }
}

function sideFor(stop: Point, neighbors: readonly Point[], index: number): LabelSide {
  const pull = neighbors.map((n) => towards(stop, n)).reduce((a, b) => ({ x: a.x + b.x, y: a.y + b.y }), { x: 0, y: 0 })
  if (Math.hypot(pull.x, pull.y) < STRAIGHT_THROUGH) {
    // Straight through: a vertical line leaves room at the side; a flat one alternates so neighbors don't collide.
    const along = towards(neighbors[0], neighbors[neighbors.length - 1])
    if (Math.abs(along.y) > Math.abs(along.x)) return 'right'
    return index % 2 === 0 ? 'above' : 'below'
  }
  if (Math.abs(pull.y) >= Math.abs(pull.x)) return pull.y < 0 ? 'below' : 'above'
  return pull.x > 0 ? 'left' : 'right'
}

/** Where to put each stop's name so it stays clear of the lines in and out of it. */
export function labelSides(points: readonly Point[]): LabelSide[] {
  return points.map((p, i) => {
    const neighbors = [points[i - 1], points[i + 1]].filter((n): n is Point => n !== undefined)
    return neighbors.length === 0 ? 'above' : sideFor(p, neighbors, i)
  })
}
