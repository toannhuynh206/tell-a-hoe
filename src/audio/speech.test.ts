import { afterEach, describe, expect, it, vi } from 'vitest'
import { canSpeak, speak, stopSpeaking } from './speech'

function stubSpeech(speakImpl: () => void = () => undefined) {
  const synth = { speak: vi.fn(speakImpl), cancel: vi.fn() }
  vi.stubGlobal('speechSynthesis', synth)
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      rate = 1
      lang = ''
      text: string
      constructor(text: string) {
        this.text = text
      }
    },
  )
  return synth
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('speech', () => {
  it('reads text aloud slowly, cancelling anything already playing', () => {
    const synth = stubSpeech()
    expect(canSpeak()).toBe(true)
    expect(speak('poinsettia')).toBe(true)
    expect(synth.cancel).toHaveBeenCalled()
    expect(synth.speak).toHaveBeenCalledWith(expect.objectContaining({ text: 'poinsettia', rate: 0.85, lang: 'en-US' }))
  })

  it('reports failure when speaking throws', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    stubSpeech(() => {
      throw new Error('no voices')
    })
    expect(speak('reindeer')).toBe(false)
  })

  it('stops speech', () => {
    const synth = stubSpeech()
    stopSpeaking()
    expect(synth.cancel).toHaveBeenCalled()
  })

  it('reports unavailable speech', () => {
    expect(canSpeak()).toBe(false)
    expect(speak('anything')).toBe(false)
    expect(() => stopSpeaking()).not.toThrow()
  })
})
