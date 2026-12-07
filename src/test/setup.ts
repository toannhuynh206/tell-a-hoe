import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

const isBrowserLike = typeof window !== 'undefined'

// jsdom has no canvas; the snowfall and confetti simply skip drawing.
if (isBrowserLike) {
  HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as unknown as HTMLCanvasElement['getContext']
}

afterEach(() => {
  if (!isBrowserLike) return
  cleanup()
  localStorage.clear()
})
