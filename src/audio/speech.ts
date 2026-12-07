/** Reads text aloud for the spelling bee. Returns false if the browser can't speak. */
export function speak(text: string): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false
  try {
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.rate = 0.85
    utterance.lang = 'en-US'
    window.speechSynthesis.speak(utterance)
    return true
  } catch (error) {
    console.warn('Speech is unavailable.', error)
    return false
  }
}

export const canSpeak = (): boolean => typeof window !== 'undefined' && 'speechSynthesis' in window

export function stopSpeaking(): void {
  if (canSpeak()) window.speechSynthesis.cancel()
}
