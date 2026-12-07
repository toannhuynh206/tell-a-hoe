import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { CLASSIC_BOARD } from './test/classicBoard'
import type { FakeSocket } from './test/fakeSocket'

vi.mock('./effects/celebrate', () => ({
  burstFrom: vi.fn(),
  celebrateWinner: vi.fn(),
  originOf: vi.fn(() => ({ x: 0.5, y: 0.5 })),
}))

const sounds = vi.hoisted(() => ({
  playOpen: vi.fn(),
  playReveal: vi.fn(),
  playCorrect: vi.fn(),
  playWrong: vi.fn(),
  playTick: vi.fn(),
  playTimeUp: vi.fn(),
  playFanfare: vi.fn(),
  playLockIn: vi.fn(),
  playSlide: vi.fn(),
  playWheel: vi.fn(),
  playWipeout: vi.fn(),
  playClimb: vi.fn(),
  playSlip: vi.fn(),
}))
vi.mock('./audio/sounds', () => sounds)

const music = vi.hoisted(() => ({ startThinkingMusic: vi.fn(), stopThinkingMusic: vi.fn(), startRaceMusic: vi.fn(), stopRaceMusic: vi.fn(), stopMusic: vi.fn(), isMusicPlaying: vi.fn() }))
vi.mock('./audio/music', () => music)

const party = vi.hoisted(() => ({ sockets: [] as FakeSocket[] }))
vi.mock('./party/client', async () => {
  const { FakeSocket } = await import('./test/fakeSocket')
  return {
    createPartySocket: () => {
      const socket = new FakeSocket({ 'host:hello': { ok: true, joinUrl: 'http://192.168.1.20:3000/play' } })
      party.sockets.push(socket)
      return socket
    },
  }
})
vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn(async () => 'data:image/png;base64,QR') } }))

beforeEach(() => {
  vi.clearAllMocks()
  party.sockets = []
})

async function startGame(options: { penalties?: boolean } = {}) {
  const user = userEvent.setup()
  render(<App board={CLASSIC_BOARD} />)
  const inputs = screen.getAllByRole('textbox')
  for (const [i, name] of ['Elves', 'Reindeer', 'Grinches'].entries()) {
    await user.clear(inputs[i])
    await user.type(inputs[i], name)
  }
  if (options.penalties) await user.click(screen.getByLabelText('Wrong answers lose points'))
  await user.click(screen.getByRole('button', { name: 'Start the game' }))
  return user
}

const dialog = () => screen.getByRole('dialog')
const teamCard = (name: string) => screen.getByRole('article', { name: new RegExp(`^${name}:`) })

describe('setup', () => {
  it('shows the title and starts a game with the chosen names', async () => {
    await startGame()
    expect(screen.getByRole('heading', { name: 'Tell a Hoe to Tell a Hoe' })).toBeInTheDocument()
    expect(teamCard('Elves')).toHaveAccessibleName('Elves: 0 points')
    expect(screen.getAllByRole('button', { name: /for \d+$/ })).toHaveLength(16)
    expect(screen.getByText('16 presents left')).toBeInTheDocument()
  })
})

describe('playing a standard question', () => {
  it('reveals the answer, awards points, marks the tile, and can undo', async () => {
    const user = await startGame()
    await user.click(screen.getByRole('button', { name: 'General Trivia for 100' }))
    expect(sounds.playOpen).toHaveBeenCalled()
    expect(within(dialog()).getByText(/McCallisters/)).toBeInTheDocument()

    await user.keyboard(' ')
    expect(within(dialog()).getByText('Paris')).toBeInTheDocument()

    await user.click(within(dialog()).getByRole('button', { name: /Elves\s*\+100/ }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(teamCard('Elves')).toHaveAccessibleName('Elves: 100 points, in the lead')
    expect(sounds.playCorrect).toHaveBeenCalledWith(100)
    expect(screen.getByLabelText('General Trivia for 100: won by Elves')).toBeInTheDocument()
    expect(screen.getByText('15 presents left')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(teamCard('Elves')).toHaveAccessibleName('Elves: 0 points')
    expect(screen.getByRole('button', { name: 'General Trivia for 100' })).toBeInTheDocument()
  })

  it('supports keyboard: space reveals, number keys award, escape goes back', async () => {
    const user = await startGame()
    await user.click(screen.getByRole('button', { name: 'General Trivia for 200' }))
    await user.keyboard(' ')
    expect(within(dialog()).getByText('Norway')).toBeInTheDocument()
    await user.keyboard('2')
    expect(teamCard('Reindeer')).toHaveAccessibleName('Reindeer: 200 points, in the lead')

    await user.click(screen.getByRole('button', { name: 'Tricky Games for 300' }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tricky Games for 300' })).toBeInTheDocument()
  })

  it('keeps the TV clean: just the three team panels, with no Wrong or Nobody buttons', async () => {
    const user = await startGame()
    await user.click(screen.getByRole('button', { name: 'General Trivia for 200' }))
    expect(within(dialog()).queryByRole('button', { name: /wrong/i })).not.toBeInTheDocument()
    expect(within(dialog()).queryByRole('button', { name: /nobody/i })).not.toBeInTheDocument()
    expect(within(dialog()).queryByRole('button', { name: /reveal/i })).not.toBeInTheDocument()
    expect(within(dialog()).queryByRole('list', { name: 'Answer order' })).not.toBeInTheDocument()
    const panel = (name: string) => within(dialog()).getByRole('button', { name: new RegExp(`^${name}`) }).closest('li')
    expect(panel('Elves')).toHaveClass('award__team--up')
  })

  it('W marks whoever is up as wrong (no penalty by default), and N retires the tile', async () => {
    const user = await startGame()
    await user.click(screen.getByRole('button', { name: 'General Trivia for 200' }))
    const panel = (name: string) => within(dialog()).getByRole('button', { name: new RegExp(`^${name}`) }).closest('li')
    await user.keyboard('w')
    expect(sounds.playWrong).toHaveBeenCalled()
    expect(panel('Elves')).toHaveClass('award__team--missed')
    expect(panel('Reindeer')).toHaveClass('award__team--up')
    expect(teamCard('Elves')).toHaveAccessibleName('Elves: 0 points')

    await user.keyboard('n')
    expect(screen.getByLabelText('General Trivia for 200: nobody scored')).toBeInTheDocument()
  })

  it('deducts points for wrong answers when penalties are on', async () => {
    const user = await startGame({ penalties: true })
    await user.click(screen.getByRole('button', { name: 'General Trivia for 300' }))
    await user.keyboard('w')
    expect(teamCard('Elves')).toHaveAccessibleName('Elves: -300 points')
  })
})

describe('fermi questions', () => {
  it('lets the host type estimates and scores the closest after the reveal', async () => {
    const user = await startGame()
    await user.click(screen.getByRole('button', { name: 'Christmas Estimations for 100' }))
    await user.type(within(dialog()).getByLabelText('Answer for Elves'), '40')
    await user.type(within(dialog()).getByLabelText('Answer for Reindeer'), '150')
    await user.type(within(dialog()).getByLabelText('Answer for Grinches'), 'lots')

    // Click off the text box so Space reveals instead of typing (the remote reveals in real play).
    await user.click(within(dialog()).getByRole('heading'))
    await user.keyboard(' ')
    const line = within(dialog()).getByRole('figure', { name: 'Guesses compared with the answer, 119' })
    expect(within(line).getByText('150')).toBeInTheDocument()
    expect(within(line).getByText('Closest!')).toBeInTheDocument()
    expect(within(line).getByText('3.0× too low')).toBeInTheDocument()
    expect(within(dialog()).getByText('No guess: Grinches')).toBeInTheDocument()

    // No point buttons on the TV for Fermi: Space gives the closest team its points.
    expect(within(dialog()).queryByRole('button', { name: /Give out points|Reindeer/ })).not.toBeInTheDocument()
    await user.keyboard(' ')
    expect(teamCard('Reindeer')).toHaveAccessibleName('Reindeer: 100 points, in the lead')
  })
})

describe('spelling questions', () => {
  it('keeps the word off the TV, blanks it out of the clues, and spells it out on reveal', async () => {
    const user = await startGame()
    await user.click(screen.getByRole('button', { name: 'Spelling Bee for 200' }))
    expect(within(dialog()).queryByText(/capitalism/i)).not.toBeInTheDocument()
    expect(within(dialog()).getByText(/private businesses compete/)).toBeInTheDocument()
    expect(within(dialog()).getByText('Black Friday is _____ wearing a Santa hat.')).toBeInTheDocument()
    expect(within(dialog()).queryByRole('button', { name: /Peek/ })).not.toBeInTheDocument()
    expect(within(dialog()).queryByRole('textbox')).not.toBeInTheDocument()

    await user.keyboard(' ')
    expect(within(dialog()).getByLabelText('capitalism')).toHaveTextContent('CAPITALISM')
    // Scored from the host remote (2 is the laptop fallback for team 2).
    await user.keyboard('2')
    expect(teamCard('Reindeer')).toHaveAccessibleName('Reindeer: 200 points, in the lead')
  })
})

describe('host controls', () => {
  it('edits scores and names manually', async () => {
    const user = await startGame()
    await user.click(screen.getByRole('button', { name: 'Edit scores' }))
    const card = teamCard('Grinches')
    await user.click(within(card).getByRole('button', { name: '+100' }))
    await user.click(within(card).getByRole('button', { name: '+100' }))
    await user.click(within(card).getByRole('button', { name: '−100' }))
    expect(teamCard('Grinches')).toHaveAccessibleName('Grinches: 100 points, in the lead')

    const rename = within(teamCard('Grinches')).getByRole('textbox', { name: 'Rename Grinches' })
    await user.clear(rename)
    await user.type(rename, 'Grinch Squad{Enter}')
    await user.click(screen.getByRole('button', { name: 'Done editing' }))
    expect(teamCard('Grinch Squad')).toBeInTheDocument()
  })

  it('toggles sound', async () => {
    const user = await startGame()
    const toggle = screen.getByRole('button', { name: 'Sound on' })
    await user.click(toggle)
    expect(screen.getByRole('button', { name: 'Sound off' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('ends the game, shows the winner, and can return to the board or start over', async () => {
    const user = await startGame()
    await user.click(screen.getByRole('button', { name: 'General Trivia for 400' }))
    await user.keyboard('3')
    await user.click(screen.getByRole('button', { name: 'End game' }))

    expect(screen.getByRole('heading', { name: 'Grinches wins!' })).toBeInTheDocument()
    expect(sounds.playFanfare).toHaveBeenCalledTimes(1)

    await user.click(screen.getByRole('button', { name: 'Back to the board' }))
    expect(teamCard('Grinches')).toHaveAccessibleName('Grinches: 400 points, in the lead')

    await user.click(screen.getByRole('button', { name: 'End game' }))
    await user.click(screen.getByRole('button', { name: 'Play again' }))
    expect(screen.getByRole('button', { name: 'Start the game' })).toBeInTheDocument()
    expect(screen.getAllByRole('textbox')[2]).toHaveValue('Grinches')
  })
})

describe('Daily Tens', () => {
  it('plays the countdown music while the round is on', async () => {
    const user = await startGame()
    await user.click(screen.getByRole('button', { name: 'Tricky Games for 200' }))
    expect(music.startThinkingMusic).not.toHaveBeenCalled()
    await user.keyboard(' ')
    expect(music.startThinkingMusic).toHaveBeenCalledTimes(1)
    await user.keyboard(' ')
    expect(music.stopThinkingMusic).toHaveBeenCalled()
  })
})

describe('end of board', () => {
  it('finishes automatically once every tile is opened', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const user = await startGame()
      for (const tile of screen.getAllByRole('button', { name: /for \d+$/ })) {
        await user.click(tile)
        // A Sled Run plays out run by run (Space sends the sleds, then starts the next run).
        // A Sled Run or Daily Tens steps through with Space (start, close/end, give out).
        const dialogClasses = screen.queryByRole('dialog')?.classList
        if (dialogClasses?.contains('bars')) {
          // Bar for Bar: start, then mark every turn missed (X), then close with Space.
          await user.keyboard(' ')
          while (!within(dialog()).queryByText('Final scores')) {
            // Spin when the wheel is up (and let it stop), then mark the turn missed.
            if (within(dialog()).queryByRole('figure', { name: 'Song wheel' })) {
              await user.keyboard(' ')
              await act(async () => {
                vi.advanceTimersByTime(7400)
              })
            }
            await user.keyboard('x')
          }
          await user.keyboard(' ')
        } else if (dialogClasses?.contains('sled-run') || dialogClasses?.contains('tens')) {
          while (screen.queryByRole('dialog')) await user.keyboard(' ')
        } else {
          await user.keyboard('n')
        }
      }
      await act(async () => {
        vi.advanceTimersByTime(2000)
      })
      expect(screen.getByRole('heading', { name: /Nobody scored/ })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Back to the board' })).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('persistence', () => {
  it('resumes a game in progress after a refresh', async () => {
    const user = await startGame()
    await user.click(screen.getByRole('button', { name: 'General Trivia for 100' }))
    await user.keyboard('1')
    cleanup()
    render(<App board={CLASSIC_BOARD} />)
    expect(teamCard('Elves')).toHaveAccessibleName('Elves: 100 points, in the lead')
    expect(screen.getByLabelText('General Trivia for 100: won by Elves')).toBeInTheDocument()
  })
})

describe('answer timer and countdown music', () => {
  it('starts the timer and music when a question opens, ticks at the end, and sounds the horn at zero', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const user = await startGame()
      await user.click(screen.getByRole('button', { name: 'General Trivia for 100' }))
      expect(music.startThinkingMusic).toHaveBeenCalledTimes(1)
      expect(within(dialog()).getByRole('button', { name: /Pause timer/ })).toBeInTheDocument()
      await act(async () => {
        vi.advanceTimersByTime(30_000)
      })
      expect(sounds.playTick).toHaveBeenCalledTimes(5)
      expect(sounds.playTimeUp).toHaveBeenCalledTimes(1)
      expect(music.stopThinkingMusic).toHaveBeenCalled()
      expect(within(dialog()).getByRole('button', { name: "Time's up" })).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('stops the music when the answer is revealed, and pauses it with the timer', async () => {
    const user = await startGame()
    await user.click(screen.getByRole('button', { name: 'General Trivia for 200' }))
    await user.keyboard('t')
    expect(music.stopThinkingMusic).toHaveBeenCalledTimes(1)
    await user.keyboard('t')
    expect(music.startThinkingMusic).toHaveBeenCalledTimes(2)
    await user.keyboard(' ')
    expect(music.stopThinkingMusic).toHaveBeenCalledTimes(2)
  })

  it('can leave the timer and music for the host to start', async () => {
    const user = userEvent.setup()
    render(<App board={CLASSIC_BOARD} />)
    await user.click(screen.getByLabelText('Start the timer and music when a question opens'))
    await user.click(screen.getByRole('button', { name: 'Start the game' }))
    await user.click(screen.getByRole('button', { name: 'General Trivia for 100' }))
    expect(music.startThinkingMusic).not.toHaveBeenCalled()
    await user.click(within(dialog()).getByRole('button', { name: 'Start 30 second timer' }))
    expect(music.startThinkingMusic).toHaveBeenCalledTimes(1)
  })
})

describe('spelling read-aloud', () => {
  it('keeps the spelling slide simple: clues and a timer, no point buttons, no music', async () => {
    const user = await startGame()
    await user.click(screen.getByRole('button', { name: 'Spelling Bee for 100' }))
    expect(within(dialog()).getByText('Spell the word.')).toBeInTheDocument()
    expect(within(dialog()).queryByRole('button', { name: /Say the word|Definition|sentence/ })).not.toBeInTheDocument()
    expect(within(dialog()).queryByRole('button', { name: /\+100/ })).not.toBeInTheDocument()
    // The timer still runs, just silently.
    const timer = within(dialog()).getByRole('button', { name: /timer/ })
    if (!/Pause/.test(timer.getAttribute('aria-label') ?? '')) await user.click(timer)
    expect(within(dialog()).getByRole('button', { name: /Pause timer/ })).toBeInTheDocument()
    expect(music.startThinkingMusic).not.toHaveBeenCalled()
  })
})
