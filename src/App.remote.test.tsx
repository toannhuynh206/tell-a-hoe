import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { CLASSIC_BOARD } from './test/classicBoard'
import type { RemoteCommand, RemoteView } from './shared/protocol'
import type { FakeSocket } from './test/fakeSocket'

vi.mock('./effects/celebrate', () => ({ burstFrom: vi.fn(), celebrateWinner: vi.fn(), originOf: vi.fn() }))
vi.mock('./audio/sounds', () => ({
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
const music = vi.hoisted(() => ({ startThinkingMusic: vi.fn(), stopThinkingMusic: vi.fn(), startRaceMusic: vi.fn(), stopRaceMusic: vi.fn(), stopMusic: vi.fn(), isMusicPlaying: vi.fn() }))
vi.mock('./audio/music', () => music)
vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn(async () => 'data:image/png;base64,QR') } }))

const REMOTE_URL = 'http://192.168.1.20:3000/remote?key=' + 'a1'.repeat(16)
const party = vi.hoisted(() => ({ sockets: [] as FakeSocket[] }))
vi.mock('./party/client', async () => {
  const { FakeSocket } = await import('./test/fakeSocket')
  return {
    createPartySocket: () => {
      const socket = new FakeSocket({
        'host:hello': { ok: true, joinUrl: 'http://192.168.1.20:3000/play', remoteUrl: REMOTE_URL },
        'host:rotate-remote': { remoteUrl: REMOTE_URL.replace('a1', 'b2') },
      })
      party.sockets.push(socket)
      return socket
    },
  }
})

beforeEach(() => {
  party.sockets = []
  vi.clearAllMocks()
})

const socket = () => party.sockets[party.sockets.length - 1]
const remoteView = () => socket().lastEmitted('host:remote-view')?.[0] as RemoteView
const command = (c: RemoteCommand) => socket().fire('remote:command', c)
const dialog = () => screen.getByRole('dialog')
const teamCard = (name: string) => screen.getByRole('article', { name: new RegExp(`^${name}:`) })

function renderOnline() {
  render(<App board={CLASSIC_BOARD} />)
  socket().fire('connect')
}

describe('host remote link on the TV', () => {
  it('keeps the remote QR hidden until asked, then shows when the remote connects', async () => {
    const user = userEvent.setup()
    renderOnline()
    expect(screen.queryByRole('img', { name: 'QR code for the host remote' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show host remote QR' }))
    expect(await screen.findByRole('img', { name: 'QR code for the host remote' })).toBeInTheDocument()

    socket().fire('remote:presence', 1)
    expect(screen.getByText('Host remote connected')).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'QR code for the host remote' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'New remote link' }))
    expect(socket().count('host:rotate-remote')).toBe(1)
  })
})

describe('remote on the same computer', () => {
  it('opens the remote in a phone-sized window', async () => {
    const user = userEvent.setup()
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    try {
      renderOnline()
      await user.click(screen.getByRole('button', { name: 'Open remote on this computer' }))
      expect(open).toHaveBeenCalledWith(expect.stringMatching(/\/remote/), 'host-remote', expect.stringContaining('width=420'))
    } finally {
      open.mockRestore()
    }
  })
})

describe('running the game from the remote', () => {
  it('starts the game, plays a turn-based question, and controls the timer and music', () => {
    renderOnline()
    expect(remoteView()).toMatchObject({ phase: 'setup' })
    command({ type: 'start-game' })
    expect(remoteView()).toMatchObject({ phase: 'playing', pickerId: 'team-1', question: null })

    command({ type: 'open', questionId: 'trivia-100' })
    expect(within(dialog()).getByText(/McCallisters/)).toBeInTheDocument()
    expect(music.startThinkingMusic).toHaveBeenCalledTimes(1)
    expect(remoteView().question).toMatchObject({ answer: 'Paris', answering: 'team-1', timer: { running: true } })

    command({ type: 'timer' })
    expect(music.stopThinkingMusic).toHaveBeenCalledTimes(1)
    expect(remoteView().question?.timer).toMatchObject({ running: false })

    command({ type: 'wrong', teamId: 'team-1' })
    expect(remoteView().question).toMatchObject({ answering: 'team-2', missed: ['team-1'] })

    command({ type: 'reveal' })
    expect(within(dialog()).getByText('Paris')).toBeInTheDocument()

    command({ type: 'award', teamId: 'team-2' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(teamCard('Team Eggnog')).toHaveAccessibleName('Team Eggnog: 100 points, in the lead')
    expect(remoteView()).toMatchObject({ pickerId: 'team-2', canUndo: true, question: null })
    expect(remoteView().board[0].tiles[0]).toMatchObject({ id: 'trivia-100', used: true })
  })

  it('changes the pick, undoes, toggles sound, and ignores used tiles', () => {
    renderOnline()
    command({ type: 'start-game' })
    command({ type: 'set-picker', teamId: 'team-3' })
    expect(remoteView().pickerId).toBe('team-3')

    command({ type: 'open', questionId: 'trivia-200' })
    command({ type: 'nobody' })
    command({ type: 'open', questionId: 'trivia-200' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    command({ type: 'undo' })
    expect(remoteView().board[0].tiles[1].used).toBe(false)

    command({ type: 'sound' })
    expect(remoteView().soundOn).toBe(false)
  })

  it('goes back to the board without using the question', () => {
    renderOnline()
    command({ type: 'start-game' })
    command({ type: 'open', questionId: 'trivia-300' })
    command({ type: 'back' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(remoteView().board[0].tiles[2].used).toBe(false)
    expect(music.stopThinkingMusic).toHaveBeenCalled()
  })

  it('reveals Fermi guesses and gives the closest team its points', () => {
    renderOnline()
    command({ type: 'start-game' })
    command({ type: 'open', questionId: 'fermi-100' })
    socket().fire('team:answer', { teamId: 'team-3', questionId: 'fermi-100', text: '120' })
    expect(remoteView().question?.submissions).toEqual({ 'team-3': '120' })
    command({ type: 'give-out' })
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    command({ type: 'reveal' })
    expect(remoteView().question?.autoAwards).toEqual([{ teamId: 'team-3', value: 100 }])
    command({ type: 'give-out' })
    expect(teamCard('Team Mistletoe')).toHaveAccessibleName('Team Mistletoe: 100 points, in the lead')
  })

  it('runs a whole Sled Run, revealing each team in turn', () => {
    renderOnline()
    command({ type: 'start-game' })
    command({ type: 'open', questionId: 'tricky-100' })
    expect(remoteView().question).toMatchObject({ kind: 'sled', prompt: 'Sled Race', sled: { intro: true } })
    command({ type: 'reveal' })
    expect(remoteView().question?.sled?.intro).toBe(true)
    command({ type: 'sled-start' })
    expect(remoteView().question).toMatchObject({ kind: 'sled', sled: { intro: false, run: 1, runs: 4, nextToShow: null } })
    socket().fire('team:answer', { teamId: 'team-1', questionId: 'tricky-100#0', text: 'Olive' })
    socket().fire('team:answer', { teamId: 'team-2', questionId: 'tricky-100#0', text: 'Frosty' })

    command({ type: 'reveal' })
    expect(remoteView().question).toMatchObject({
      submissions: { 'team-1': 'Olive', 'team-2': 'Frosty' },
      sled: { shown: [], nextToShow: 'team-1', rateable: [] },
    })
    command({ type: 'sled-show' })
    command({ type: 'sled-show' })
    // Frosty isn't on the list: the host can give it a trail, and change it.
    expect(remoteView().question?.sled).toMatchObject({
      shown: ['team-1', 'team-2'],
      nextToShow: 'team-3',
      rateable: [{ teamId: 'team-2', typed: 'Frosty', tier: null }],
    })
    command({ type: 'sled-rate', teamId: 'team-2', tier: 'black' })
    expect(remoteView().question?.sled?.rateable).toEqual([{ teamId: 'team-2', typed: 'Frosty', tier: 'black' }])
    expect(within(dialog()).getByRole('list', { name: 'Sled race' })).toHaveTextContent('Black! 85 pts')
    command({ type: 'sled-rate', teamId: 'team-2', tier: 'green' })
    expect(within(dialog()).getByRole('list', { name: 'Sled race' })).toHaveTextContent('Green! 30 pts')
    command({ type: 'sled-next' })
    expect(remoteView().question?.sled?.run).toBe(1)
    command({ type: 'sled-show' })
    expect(remoteView().question?.sled?.nextToShow).toBeNull()

    for (let run = 1; run < 4; run += 1) {
      command({ type: 'sled-next' })
      command({ type: 'reveal' })
      for (let team = 0; team < 3; team += 1) command({ type: 'sled-show' })
    }
    command({ type: 'sled-next' })
    expect(remoteView().question).toMatchObject({ prompt: 'Final standings', sled: { finished: true } })
    expect(within(dialog()).getByRole('list', { name: 'Final standings' })).toBeInTheDocument()
    command({ type: 'give-out' })
    expect(teamCard('Team Grinch')).toHaveAccessibleName('Team Grinch: 100 points, in the lead')
  })

  it('lets the host accept a close answer: corrected on the TV and scored at that trail', () => {
    renderOnline()
    command({ type: 'start-game' })
    command({ type: 'open', questionId: 'tricky-100' })
    command({ type: 'sled-start' })
    socket().fire('team:answer', { teamId: 'team-1', questionId: 'tricky-100#0', text: 'Rulodph' })
    command({ type: 'reveal' })
    command({ type: 'sled-show' })

    // Not exact, so it isn't counted on its own: the remote offers it to the host.
    expect(remoteView().question?.sled).toMatchObject({
      rateable: [{ teamId: 'team-1', typed: 'Rulodph', tier: null }],
      suggestions: [{ teamId: 'team-1', typed: 'Rulodph', text: 'Rudolph', label: 'Bunny Hill', points: 10 }],
    })
    expect(within(dialog()).getByRole('list', { name: 'Sled race' })).toHaveTextContent('Rulodph')

    command({ type: 'sled-correct', teamId: 'team-1' })
    expect(remoteView().question?.sled).toMatchObject({ rateable: [], suggestions: [] })
    const board = within(dialog()).getByRole('list', { name: 'Sled race' })
    expect(board).toHaveTextContent('Rudolph')
    expect(board).not.toHaveTextContent('Rulodph')
    expect(board).toHaveTextContent('Bunny Hill! 10 pts')
  })

  it('ends the game and resumes it', () => {
    renderOnline()
    command({ type: 'start-game' })
    command({ type: 'end-game' })
    expect(remoteView().phase).toBe('finished')
    command({ type: 'resume' })
    expect(remoteView().phase).toBe('playing')
  })
})

describe('Beerio Kart (Tricky Games 400)', () => {
  it('shows the title card, and the host awards the winning team 400 from the remote', () => {
    renderOnline()
    command({ type: 'start-game' })
    command({ type: 'open', questionId: 'tricky-400' })
    expect(within(dialog()).getByRole('heading', { name: 'Beerio Kart' })).toBeInTheDocument()
    expect(within(dialog()).getByRole('list', { name: 'Rules' })).toHaveTextContent('4 racers per team.')
    expect(remoteView().question).toMatchObject({ kind: 'event', prompt: 'Beerio Kart', timer: null })
    expect(music.startThinkingMusic).not.toHaveBeenCalled()

    command({ type: 'award', teamId: 'team-3' })
    expect(teamCard('Team Mistletoe')).toHaveAccessibleName('Team Mistletoe: 400 points, in the lead')
    expect(screen.getByLabelText('Tricky Games for 400: won by Team Mistletoe')).toBeInTheDocument()
  })

  it('can be awarded by clicking or with number keys on the laptop, or closed with nobody', async () => {
    const user = userEvent.setup()
    renderOnline()
    command({ type: 'start-game' })
    command({ type: 'open', questionId: 'tricky-400' })
    await user.click(within(dialog()).getByRole('button', { name: /Team Eggnog\s*\+400/ }))
    expect(teamCard('Team Eggnog')).toHaveAccessibleName('Team Eggnog: 400 points, in the lead')

    command({ type: 'undo' })
    command({ type: 'open', questionId: 'tricky-400' })
    command({ type: 'nobody' })
    expect(screen.getByLabelText('Tricky Games for 400: nobody scored')).toBeInTheDocument()
  })
})

describe('Bar for Bar (Tricky Games 300)', () => {
  it('starts over from the rules slide when a saved game had already reached double or nothing', () => {
    renderOnline()
    command({ type: 'start-game' })
    command({ type: 'open', questionId: 'tricky-300' })
    command({ type: 'bars-start' })
    command({ type: 'bars-spin' })
    expect(remoteView().question?.bars).toMatchObject({ started: true, turn: { needsSpin: false } })

    command({ type: 'bars-reset' })
    expect(remoteView().question?.bars).toMatchObject({ started: false, totals: { 'team-1': 0 } })
    expect(within(dialog()).getByRole('list', { name: 'How to play' })).toBeInTheDocument()
  })

  const waitForWheel = () =>
    act(async () => {
      vi.advanceTimersByTime(7400)
    })

  it('spins for each song, the last rep in a level gets what is left, and gives out the points', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    // The wheel always lands on the first song still in the pool.
    vi.spyOn(Math, 'random').mockReturnValue(0)
    try {
      renderOnline()
      command({ type: 'start-game' })
      command({ type: 'open', questionId: 'tricky-300' })
      expect(within(dialog()).getByRole('heading', { name: 'Bar for Bar' })).toBeInTheDocument()
      command({ type: 'bars-start' })
      expect(remoteView().question?.bars?.turn).toMatchObject({ levelName: 'Christmas Songs', teamId: 'team-1', needsSpin: true, title: '' })
      expect(within(dialog()).getByRole('figure', { name: 'Song wheel' })).toBeInTheDocument()

      // Results don't count while the wheel is up.
      command({ type: 'bars-result', correct: true })
      expect(remoteView().question?.bars?.totals['team-1']).toBe(0)

      // The wedges are blank; the song only shows once the wheel lands.
      expect(within(dialog()).queryByText('All I Want for Christmas Is You')).not.toBeInTheDocument()
      command({ type: 'bars-spin' })
      expect(remoteView().question?.bars?.turn).toMatchObject({ needsSpin: false, title: 'All I Want for Christmas Is You', hasVideo: true })
      expect(within(dialog()).queryByText('All I Want for Christmas Is You')).not.toBeInTheDocument()
      await act(async () => {
        vi.advanceTimersByTime(5100)
      })
      expect(within(dialog()).getByRole('figure', { name: 'The wheel landed' })).toHaveTextContent('All I Want for Christmas Is You')
      expect(within(dialog()).getByRole('heading', { name: 'Your song is…' })).toBeInTheDocument()
      await waitForWheel()
      expect(within(dialog()).getByRole('heading', { name: /All I Want for Christmas Is You/ })).toBeInTheDocument()
      command({ type: 'bars-result', correct: true })

      // The host can rig the wheel: the remote lists what's left, and the TV lands on the pick.
      expect(remoteView().question?.bars?.turn?.choices).toEqual([
        { song: 1, title: 'Last Christmas', artist: 'Wham!' },
        { song: 2, title: 'Mistletoe', artist: 'Justin Bieber' },
      ])
      command({ type: 'bars-spin', song: 2 })
      expect(remoteView().question?.bars?.turn).toMatchObject({ teamId: 'team-2', title: 'Mistletoe', choices: [] })
      await waitForWheel()
      command({ type: 'bars-result', correct: false })

      // Team 3 doesn't spin: Last Christmas is the only Christmas song left.
      expect(remoteView().question?.bars?.turn).toMatchObject({ teamId: 'team-3', needsSpin: false, title: 'Last Christmas' })
      expect(within(dialog()).queryByRole('figure', { name: 'Song wheel' })).not.toBeInTheDocument()
      command({ type: 'bars-result', correct: true })

      // Throwbacks: a fresh pool.
      expect(remoteView().question?.bars?.turn).toMatchObject({ levelName: 'Throwbacks', teamId: 'team-1', points: 100, needsSpin: true })
      command({ type: 'bars-spin' })
      await waitForWheel()
      expect(remoteView().question?.bars?.turn?.title).toBe('Breaking Free')
      command({ type: 'bars-result', correct: true })
      command({ type: 'bars-spin' })
      await waitForWheel()
      command({ type: 'bars-result', correct: false })
      command({ type: 'bars-result', correct: true })

      // Both rounds done: Grinch and Mistletoe tie at 200, so the host picks who gambles.
      const bonus = () => remoteView().question?.bars?.bonus
      expect(remoteView().question?.bars).toMatchObject({ finished: false, totals: { 'team-1': 200, 'team-2': 0, 'team-3': 200 } })
      // Grinch picked the tile, so it's listed first and named on the TV; otherwise rock, paper, scissors.
      expect(bonus()).toMatchObject({ stage: 'team', tied: ['team-1', 'team-3'], picker: 'team-1', stake: 200 })
      expect(within(dialog()).getByText("It's a tie for the lead at 200!")).toBeInTheDocument()
      expect(within(dialog()).getByText(/Team Grinch picked this tile, so it's theirs, or settle it with rock, paper, scissors!/)).toBeInTheDocument()
      command({ type: 'bars-bonus-team', teamId: 'team-3' })

      // Double or nothing: going back undoes the last choice.
      expect(bonus()).toMatchObject({ stage: 'offer', teamId: 'team-3' })
      expect(within(dialog()).getByText('Sing one more right')).toBeInTheDocument()
      command({ type: 'bars-bonus-gamble', gamble: true })
      expect(bonus()?.stage).toBe('category')
      command({ type: 'bars-back' })
      expect(bonus()?.stage).toBe('offer')
      command({ type: 'bars-bonus-gamble', gamble: true })

      // The team calls Disney; the host rigs the wheel to Hakuna Matata.
      expect(bonus()?.categories).toEqual(['Disney', 'Popular Country', 'Popular Rap'])
      command({ type: 'bars-bonus-category', category: 0 })
      expect(bonus()).toMatchObject({ stage: 'spin', category: 'Disney' })
      expect(bonus()?.choices.map((c) => c.title)).toEqual(['Under the Sea', 'Hakuna Matata', 'Let It Go'])
      command({ type: 'bars-spin', song: 1 })
      await waitForWheel()
      expect(bonus()).toMatchObject({ stage: 'sing', song: { title: 'Hakuna Matata', hasVideo: true } })
      command({ type: 'bars-result', correct: true })

      // Doubled: Mistletoe 400, Grinch keeps 200.
      expect(remoteView().question?.bars).toMatchObject({ finished: true, totals: { 'team-1': 200, 'team-2': 0, 'team-3': 400 } })
      expect(within(dialog()).getByText('Team Mistletoe doubled it to 400!')).toBeInTheDocument()
      command({ type: 'give-out' })
      expect(teamCard('Team Mistletoe')).toHaveAccessibleName('Team Mistletoe: 400 points, in the lead')
      expect(teamCard('Team Grinch')).toHaveAccessibleName('Team Grinch: 200 points')
    } finally {
      vi.restoreAllMocks()
      vi.useRealTimers()
    }
  })
})
