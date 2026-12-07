import { useEffect } from 'react'
import { startRaceMusic, startThinkingMusic, stopRaceMusic, stopThinkingMusic } from '../audio/music'

/** Plays the countdown music exactly while `playing` is true, and always stops on unmount. */
export function useThinkingMusic(playing: boolean): void {
  useEffect(() => {
    if (!playing) return undefined
    startThinkingMusic()
    return stopThinkingMusic
  }, [playing])
}

/** The hyped-up race music (the Math Ladder), exactly while `playing` is true. */
export function useRaceMusic(playing: boolean): void {
  useEffect(() => {
    if (!playing) return undefined
    startRaceMusic()
    return stopRaceMusic
  }, [playing])
}
