import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useCountdown } from './useCountdown'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const advance = (seconds: number) =>
  act(() => {
    vi.advanceTimersByTime(seconds * 1000)
  })

describe('useCountdown', () => {
  it('counts down while running and pauses on toggle', () => {
    const onTick = vi.fn()
    const { result } = renderHook(() => useCountdown(10, { onTick }))
    expect(result.current.running).toBe(false)

    act(() => result.current.toggle())
    advance(3)
    expect(result.current.remaining).toBe(7)
    expect(onTick).toHaveBeenLastCalledWith(7)

    act(() => result.current.toggle())
    advance(3)
    expect(result.current.remaining).toBe(7)
  })

  it('stops at zero, fires onDone once, and restarts from the top', () => {
    const onDone = vi.fn()
    const { result } = renderHook(() => useCountdown(2, { onDone }))
    act(() => result.current.toggle())
    advance(5)
    expect(result.current.remaining).toBe(0)
    expect(result.current.running).toBe(false)
    expect(onDone).toHaveBeenCalledTimes(1)

    act(() => result.current.toggle())
    expect(result.current.remaining).toBe(2)
    expect(result.current.running).toBe(true)
  })

  it('can start on its own', () => {
    const { result } = renderHook(() => useCountdown(5, { autoStart: true }))
    expect(result.current.running).toBe(true)
    advance(2)
    expect(result.current.remaining).toBe(3)
  })

  it('resets to full time and stops', () => {
    const { result } = renderHook(() => useCountdown(5))
    act(() => result.current.toggle())
    advance(2)
    act(() => result.current.reset())
    expect(result.current.remaining).toBe(5)
    expect(result.current.running).toBe(false)
  })
})
