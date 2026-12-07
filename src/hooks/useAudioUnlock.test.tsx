import { act, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SoundPrompt } from '../components/SoundPrompt'
import { useAudioUnlock } from './useAudioUnlock'

const engine = vi.hoisted(() => ({ running: false, unlockAudio: vi.fn(), isAudioRunning: vi.fn() }))
vi.mock('../audio/engine', () => ({
  unlockAudio: engine.unlockAudio,
  isAudioRunning: engine.isAudioRunning,
}))

function Probe() {
  const ready = useAudioUnlock()
  return ready ? <p>sound ready</p> : <SoundPrompt />
}

beforeEach(() => {
  engine.isAudioRunning.mockReturnValue(false)
  engine.unlockAudio.mockResolvedValue(true)
})

describe('useAudioUnlock', () => {
  it('asks for a click, then unlocks sound on the first click anywhere', async () => {
    render(<Probe />)
    expect(screen.getByRole('status')).toHaveTextContent('Click anywhere on this screen once to turn on the sound')
    await act(async () => {
      window.dispatchEvent(new Event('pointerdown'))
    })
    expect(engine.unlockAudio).toHaveBeenCalledTimes(1)
    expect(screen.getByText('sound ready')).toBeInTheDocument()
  })

  it('also unlocks on a key press, and keeps asking if the browser still refuses', async () => {
    engine.unlockAudio.mockResolvedValueOnce(false)
    render(<Probe />)
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }))
    })
    expect(screen.getByRole('status')).toBeInTheDocument()
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }))
    })
    expect(screen.getByText('sound ready')).toBeInTheDocument()
  })

  it('skips the prompt when sound is already allowed', () => {
    engine.isAudioRunning.mockReturnValue(true)
    render(<Probe />)
    expect(screen.getByText('sound ready')).toBeInTheDocument()
  })
})
