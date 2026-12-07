import confetti from 'canvas-confetti'

const SNOW = '#FBFAF7'

/** Small burst in a team's color from a point on screen (0–1 coordinates). */
export function burstFrom(color: string, origin: { x: number; y: number }, intensity = 1): void {
  try {
    void confetti({
      particleCount: Math.round(50 * intensity),
      spread: 70,
      startVelocity: 38,
      origin,
      colors: [color, SNOW],
      scalar: 0.9,
      disableForReducedMotion: true,
    })
  } catch (error) {
    console.warn('Confetti failed to render.', error)
  }
}

/** Big two-sided celebration for the winner screen. */
export function celebrateWinner(colors: readonly string[]): void {
  const shared = { particleCount: 120, spread: 80, startVelocity: 55, colors: [...colors, SNOW], disableForReducedMotion: true }
  try {
    void confetti({ ...shared, angle: 60, origin: { x: 0, y: 0.8 } })
    void confetti({ ...shared, angle: 120, origin: { x: 1, y: 0.8 } })
  } catch (error) {
    console.warn('Confetti failed to render.', error)
  }
}

/** Screen-space center of an element as 0–1 coordinates, for aiming bursts. */
export function originOf(element: Element | null): { x: number; y: number } {
  if (!element || typeof window === 'undefined') return { x: 0.5, y: 0.8 }
  const rect = element.getBoundingClientRect()
  return {
    x: (rect.left + rect.width / 2) / window.innerWidth,
    y: (rect.top + rect.height / 2) / window.innerHeight,
  }
}
