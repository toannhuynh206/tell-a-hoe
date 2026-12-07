import { describe, expect, it } from 'vitest'
import { fermiScale, formatShort } from './fermiScale'

describe('formatShort', () => {
  it.each([
    [822, '822'],
    [1200, '1.2K'],
    [25_000_000, '25M'],
    [1_300_000_000, '1.3B'],
    [2_000_000_000_000, '2T'],
    [0.5, '0.5'],
  ])('%d -> %s', (value, label) => {
    expect(formatShort(value)).toBe(label)
  })
})

describe('fermiScale', () => {
  it('places values on a log scale with room either side', () => {
    const scale = fermiScale([100, 10_000])
    expect(scale.at(100)).toBeGreaterThan(0)
    expect(scale.at(10_000)).toBeLessThan(1)
    expect(scale.at(1000)).toBeCloseTo((scale.at(100) + scale.at(10_000)) / 2)
  })

  it('labels powers of ten across the range, thinning them when there are many', () => {
    expect(fermiScale([100, 10_000]).ticks.map((t) => t.label)).toEqual(['100', '1K', '10K'])
    expect(fermiScale([1, 1e12]).ticks.length).toBeLessThanOrEqual(7)
  })

  it('handles a single value or identical guesses', () => {
    const scale = fermiScale([500, 500])
    expect(scale.at(500)).toBeCloseTo(0.5)
  })

  it('clamps values outside the range', () => {
    const scale = fermiScale([10, 100])
    expect(scale.at(1e9)).toBe(1)
    expect(scale.at(0.0001)).toBe(0)
  })
})
