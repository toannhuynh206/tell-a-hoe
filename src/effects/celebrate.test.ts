import confetti from 'canvas-confetti'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { burstFrom, celebrateWinner, originOf } from './celebrate'

vi.mock('canvas-confetti', () => ({ default: vi.fn() }))

const mocked = vi.mocked(confetti)

afterEach(() => vi.clearAllMocks())

describe('celebrate', () => {
  it('bursts in the team color, scaled by intensity, respecting reduced motion', () => {
    burstFrom('#4CC38A', { x: 0.2, y: 0.9 }, 2)
    expect(mocked).toHaveBeenCalledWith(
      expect.objectContaining({
        particleCount: 100,
        origin: { x: 0.2, y: 0.9 },
        colors: expect.arrayContaining(['#4CC38A']),
        disableForReducedMotion: true,
      }),
    )
  })

  it('fires from both sides for the winner', () => {
    celebrateWinner(['#111111'])
    expect(mocked).toHaveBeenCalledTimes(2)
  })

  it('never throws if confetti fails', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    mocked.mockImplementation(() => {
      throw new Error('no canvas')
    })
    expect(() => burstFrom('#fff', { x: 0, y: 0 })).not.toThrow()
    expect(() => celebrateWinner([])).not.toThrow()
  })

  it('aims at the center of an element, or bottom-center without one', () => {
    const el = document.createElement('div')
    el.getBoundingClientRect = () => ({ left: 0, top: 0, width: window.innerWidth, height: window.innerHeight }) as DOMRect
    expect(originOf(el)).toEqual({ x: 0.5, y: 0.5 })
    expect(originOf(null)).toEqual({ x: 0.5, y: 0.8 })
  })
})
