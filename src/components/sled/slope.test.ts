import { describe, expect, it } from 'vitest'
import { BASE, pointAt, slopeLine, snowShape, SUMMIT } from './slope'

describe('slope geometry', () => {
  it('runs from the summit to the base', () => {
    expect(pointAt(0)).toMatchObject({ x: SUMMIT.x, y: SUMMIT.y })
    expect(pointAt(1)).toMatchObject({ x: BASE.x, y: BASE.y })
  })

  it('clamps positions past either end', () => {
    expect(pointAt(-1)).toEqual(pointAt(0))
    expect(pointAt(2)).toEqual(pointAt(1))
  })

  it('always goes downhill, steepest near the top', () => {
    const ys = [0, 0.25, 0.5, 0.75, 1].map((t) => pointAt(t).y)
    expect([...ys].sort((a, b) => a - b)).toEqual(ys)
    expect(pointAt(0.05).angle).toBeGreaterThan(pointAt(0.95).angle)
    expect(pointAt(0.5).angle).toBeGreaterThan(0)
  })

  it('draws the slope and a closed snow shape with a rounded back side', () => {
    expect(slopeLine()).toMatch(/^M 90 72 L/)
    expect(snowShape()).toMatch(/^M 0 400 L 0 242 Q .* L 1000 318 L 1000 400 Z$/)
    expect(snowShape()).not.toMatch(/NaN/)
  })

})
