import { useEffect, useState } from 'react'
import { isAudioRunning, unlockAudio } from '../audio/engine'

const GESTURES = ['pointerdown', 'keydown', 'touchstart'] as const

/**
 * Browsers mute a page until someone clicks or presses a key on it. When the game is run from
 * the host remote, nobody touches the TV, so this unlocks sound on the TV's first interaction
 * and reports whether sound can play yet.
 */
export function useAudioUnlock(): boolean {
  const [ready, setReady] = useState(isAudioRunning)

  useEffect(() => {
    if (ready) return undefined
    const onGesture = () => {
      void unlockAudio().then((ok) => {
        if (ok) setReady(true)
      })
    }
    GESTURES.forEach((g) => window.addEventListener(g, onGesture, { capture: true }))
    return () => GESTURES.forEach((g) => window.removeEventListener(g, onGesture, { capture: true }))
  }, [ready])

  return ready
}
