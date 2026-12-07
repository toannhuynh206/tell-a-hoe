import { describe, expect, it } from 'vitest'
import { clampVolume } from './volume'

describe('clampVolume', () => {
  it('keeps the volume between 0 and 100', () => {
    expect(clampVolume(-10)).toBe(0)
    expect(clampVolume(55.4)).toBe(55)
    expect(clampVolume(110)).toBe(100)
  })
})
