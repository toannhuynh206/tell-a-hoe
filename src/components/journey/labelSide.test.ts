import { describe, expect, it } from 'vitest'
import { labelSides } from './labelSide'

// Screen points: x grows right, y grows down.
describe('labelSides', () => {
  it('puts each label on the side away from its route lines', () => {
    // Italy, Austria, Hungary, Romania, Ukraine, Belarus: north, east, east, north, north.
    const points = [
      { x: 100, y: 300 },
      { x: 130, y: 200 },
      { x: 250, y: 205 },
      { x: 350, y: 215 },
      { x: 365, y: 120 },
      { x: 380, y: 20 },
    ]
    expect(labelSides(points)).toEqual(['below', 'above', 'above', 'below', 'right', 'above'])
  })

  it('goes left when the route comes in from the right', () => {
    expect(labelSides([{ x: 0, y: 0 }, { x: 100, y: 0 }])).toEqual(['left', 'right'])
  })

  it('alternates above and below along a straight east-west line', () => {
    const points = [0, 100, 200, 300].map((x) => ({ x, y: 0 }))
    expect(labelSides(points)).toEqual(['left', 'below', 'above', 'right'])
  })

  it('handles a single stop', () => {
    expect(labelSides([{ x: 5, y: 5 }])).toEqual(['above'])
  })
})
