const SLIDE_BASE_MS = 1400
const SLIDE_MS_PER_POINT = 26

/** Deeper cuts slide longer: about 1.7s for a Bunny Hill, 4s for a Double Black all the way down. */
export const slideMs = (points: number): number => SLIDE_BASE_MS + points * SLIDE_MS_PER_POINT
