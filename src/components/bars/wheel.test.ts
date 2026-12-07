import { describe, expect, it } from 'vitest'
import { landingRotation, pegTimes, pickRandom, wedgePath } from './wheel'

/** Which segment sits under the pointer (top) after rotating the wheel by `deg` clockwise. */
const under = (deg: number, count: number) => Math.floor((((360 - (deg % 360)) % 360) / 360) * count)

describe('wheel', () => {
  it('lands the chosen segment under the pointer, after several full turns', () => {
    for (const count of [2, 3, 5]) {
      for (let i = 0; i < count; i += 1) {
        for (const jitter of [0, 0.5, 1]) {
          const r = landingRotation(i, count, jitter)
          expect(r).toBeGreaterThan(4 * 360)
          expect(under(r, count)).toBe(i)
        }
      }
    }
  })

  it('draws wedges', () => {
    expect(wedgePath(0, 2, 100)).toMatch(/^M 0 0 L 0.00 -100.00 A 100 100 0 0 1 0.00 100.00 Z$/)
    expect(wedgePath(0, 1, 100)).toMatch(/^M 0 -100 A/)
  })
})

describe('pickRandom', () => {
  it('can land on every option, and never past the end', () => {
    expect(pickRandom([4, 7, 9], () => 0)).toBe(4)
    expect(pickRandom([4, 7, 9], () => 0.5)).toBe(7)
    expect(pickRandom([4, 7, 9], () => 0.9999)).toBe(9)
    expect(pickRandom([4, 7, 9], () => 1)).toBe(9)
  })
})

describe('pegTimes', () => {
  it('clicks once per peg, quick at first and slower as the wheel eases to a stop', () => {
    const times = pegTimes(360, 5, 30)
    expect(times).toHaveLength(12)
    expect(times.at(-1)).toBeCloseTo(5)
    const gaps = times.slice(1).map((t, i) => t - times[i])
    expect(gaps.every((g, i) => i === 0 || g >= gaps[i - 1])).toBe(true)
    // Ease-out cubic: halfway round takes about a fifth of the time.
    expect(times[5]).toBeCloseTo(5 * (1 - Math.cbrt(0.5)))
  })
})
