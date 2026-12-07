export interface RateLimit {
  readonly limit: number
  readonly windowMs: number
}

/** Sliding-window limiter. Returns a function that answers "may this event through?". */
export function createRateLimiter({ limit, windowMs }: RateLimit, now: () => number = Date.now): () => boolean {
  let stamps: readonly number[] = []
  return () => {
    const t = now()
    stamps = stamps.filter((s) => t - s < windowMs)
    if (stamps.length >= limit) return false
    stamps = [...stamps, t]
    return true
  }
}
