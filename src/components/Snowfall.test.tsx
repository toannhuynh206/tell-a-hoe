import { render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Snowfall } from './Snowfall'

function fakeContext() {
  return { setTransform: vi.fn(), clearRect: vi.fn(), beginPath: vi.fn(), arc: vi.fn(), fill: vi.fn(), fillStyle: '' }
}

function setReducedMotion(reduce: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduce && query.includes('reduce') }))
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('Snowfall', () => {
  it('draws flakes each frame and cleans up on unmount', () => {
    setReducedMotion(false)
    const ctx = fakeContext()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
    const cancel = vi.fn()
    vi.stubGlobal('cancelAnimationFrame', cancel)

    const { container, unmount } = render(<Snowfall />)
    expect(container.querySelector('canvas')).toHaveAttribute('aria-hidden', 'true')

    frames[0](16)
    frames[1](32)
    expect(ctx.arc).toHaveBeenCalled()
    expect(frames.length).toBeGreaterThan(2)

    window.dispatchEvent(new Event('resize'))
    unmount()
    expect(cancel).toHaveBeenCalled()
  })

  it('draws a single still frame when reduced motion is preferred', () => {
    setReducedMotion(true)
    const ctx = fakeContext()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))

    render(<Snowfall />)
    frames[0](16)
    expect(frames).toHaveLength(1)
  })
})
