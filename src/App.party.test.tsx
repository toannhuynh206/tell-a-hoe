import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { CLASSIC_BOARD } from './test/classicBoard'
import type { PublicView } from './shared/protocol'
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
vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn(async () => 'data:image/png;base64,QR') } }))

const JOIN_URL = 'http://192.168.1.20:3000/play'
const party = vi.hoisted(() => ({ sockets: [] as FakeSocket[], hello: null as unknown }))
vi.mock('./party/client', async () => {
  const { FakeSocket } = await import('./test/fakeSocket')
  return {
    createPartySocket: () => {
      const socket = new FakeSocket({ 'host:hello': party.hello })
      party.sockets.push(socket)
      return socket
    },
  }
})

beforeEach(() => {
  party.sockets = []
  party.hello = { ok: true, joinUrl: JOIN_URL }
})

const socket = () => party.sockets[party.sockets.length - 1]
const lastView = () => socket().lastEmitted('host:view')?.[0] as PublicView
const dialog = () => screen.getByRole('dialog')
const teamCard = (name: string) => screen.getByRole('article', { name: new RegExp(`^${name}:`) })

function renderOnline() {
  const user = userEvent.setup()
  render(<App board={CLASSIC_BOARD} />)
  socket().fire('connect')
  return user
}

async function startOnline() {
  const user = renderOnline()
  await user.click(screen.getByRole('button', { name: 'Start the game' }))
  return user
}

describe('joining from phones', () => {
  it('shows the QR code and join link once the party server answers', async () => {
    renderOnline()
    expect(await screen.findByRole('img', { name: `QR code for ${JOIN_URL}` })).toBeInTheDocument()
    expect(screen.getByText('192.168.1.20:3000/play')).toBeInTheDocument()
    expect(socket().count('host:view')).toBeGreaterThan(0)
  })

  it('explains when the party server is not running', () => {
    render(<App board={CLASSIC_BOARD} />)
    socket().fire('connect_error', new Error('refused'))
    expect(screen.getByText(/party server is not running/)).toBeInTheDocument()
  })

  it('shows only a "this is the TV" note, with no game, when opened away from the laptop', () => {
    party.hello = { ok: false, reason: 'Open the host screen on the laptop running the game (http://localhost).' }
    renderOnline()
    expect(screen.getByRole('alertdialog', { name: 'This is the TV screen' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Join a team' })).toHaveAttribute('href', '/play')
    expect(screen.queryByRole('button', { name: 'Start the game' })).not.toBeInTheDocument()
  })

  it('shows names chosen on phones and which phones are connected', () => {
    renderOnline()
    socket().fire('team:rename', { teamId: 'team-2', name: 'Sugar Plums' })
    socket().fire('presence', ['team-2'])
    expect(screen.getAllByRole('textbox')[1]).toHaveValue('Sugar Plums')
    expect(screen.getByText('Sugar Plums: phone connected')).toBeInTheDocument()
    expect(lastView().teams[1].name).toBe('Sugar Plums')
  })

  it('opens the join panel from the board and closes it with Escape', async () => {
    const user = await startOnline()
    await user.click(screen.getByRole('button', { name: 'Phones' }))
    expect(screen.getByRole('dialog', { name: 'Join from phones' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Join from phones' })).not.toBeInTheDocument()
  })
})

describe('taking turns', () => {
  it('tells phones whose pick it is, and passes the question along the turn order on a miss', async () => {
    const user = await startOnline()
    expect(lastView().pickerId).toBe('team-1')
    expect(screen.getByRole('button', { name: "Team Grinch's pick" })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'General Trivia for 100' }))
    expect(lastView().question).toMatchObject({
      id: 'trivia-100',
      inputMode: 'none',
      answer: null,
      answerOrder: ['team-1', 'team-2', 'team-3'],
      answering: 'team-1',
    })
    const panel = (name: string) => within(dialog()).getByRole('button', { name: new RegExp(`^${name}`) }).closest('li')
    expect(panel('Team Grinch')).toHaveClass('award__team--up')

    await user.keyboard('w')
    expect(panel('Team Eggnog')).toHaveClass('award__team--up')
    expect(lastView().question).toMatchObject({ answering: 'team-2', missed: ['team-1'] })

    await user.click(within(dialog()).getByRole('button', { name: /Team Eggnog\s*\+100/ }))
    expect(teamCard('Team Eggnog')).toHaveAccessibleName('Team Eggnog: 100 points, in the lead')
    expect(lastView().pickerId).toBe('team-2')
  })

  it('lets the host hand the pick to another team', async () => {
    const user = await startOnline()
    await user.click(screen.getByRole('button', { name: "Team Grinch's pick" }))
    expect(screen.getByRole('button', { name: "Team Eggnog's pick" })).toBeInTheDocument()
    expect(within(teamCard('Team Eggnog')).getByText('Picking')).toBeInTheDocument()
    expect(within(teamCard('Team Grinch')).queryByText('Picking')).not.toBeInTheDocument()
    expect(lastView().pickerId).toBe('team-2')
  })
})

describe('typed answers from phones', () => {
  it('runs spelling in turn: one team spells out loud, and the word never reaches phones early', async () => {
    const user = await startOnline()
    await user.click(screen.getByRole('button', { name: 'Spelling Bee for 300' }))
    expect(lastView().question).toMatchObject({ id: 'spelling-300', inputMode: 'none', prompt: null, answering: 'team-1' })
    expect(JSON.stringify(lastView())).not.toMatch(/mischievous/i)
    expect(within(dialog()).queryByRole('textbox')).not.toBeInTheDocument()

    await user.keyboard(' ')
    expect(lastView().question).toMatchObject({ answer: 'mischievous', verdicts: null, answering: null })
    // Scored from the host remote (1 is the laptop fallback for team 1).
    await user.keyboard('1')
    expect(teamCard('Team Grinch')).toHaveAccessibleName('Team Grinch: 300 points, in the lead')
  })

  it('collects Fermi estimates from phones and reveals them on the number line', async () => {
    const user = await startOnline()
    await user.click(screen.getByRole('button', { name: 'Christmas Estimations for 200' }))
    expect(lastView().question).toMatchObject({ inputMode: 'number', answerOrder: [], answering: null })
    socket().fire('team:answer', { teamId: 'team-1', questionId: 'fermi-200', text: '100' })
    socket().fire('team:answer', { teamId: 'team-2', questionId: 'fermi-200', text: '50k' })
    expect(within(dialog()).getAllByText('Locked in')).toHaveLength(2)

    await user.keyboard(' ')
    const line = within(dialog()).getByRole('figure', { name: 'Guesses compared with the answer, 51.1K' })
    expect(within(line).getByText('50K')).toBeInTheDocument()
    expect(within(line).getByText('Closest!')).toBeInTheDocument()
    expect(within(dialog()).getByText('No guess: Team Mistletoe')).toBeInTheDocument()
    expect(within(dialog()).getByText('Team Eggnog was closest!')).toBeInTheDocument()
    expect(within(dialog()).getByText('50K vs. 51.1K')).toBeInTheDocument()
    const napkin = within(dialog()).getByRole('list', { name: 'Napkin math' })
    expect(within(napkin).getAllByRole('listitem')).toHaveLength(4)
    expect(napkin).toHaveTextContent('The real total: 51,119 seconds, just over 14 hours')
    expect(lastView().question?.explanation).toHaveLength(4)
    expect(lastView().question?.verdicts?.['team-2']).toMatchObject({ correct: true, points: 200 })
  })

  it('plots Fermi guesses by itself once every phone locks in, and a tie pays both teams', async () => {
    const user = await startOnline()
    await user.click(screen.getByRole('button', { name: 'Christmas Estimations for 200' }))
    // No point buttons on the TV for Fermi.
    expect(within(dialog()).queryByRole('button', { name: /\+200/ })).not.toBeInTheDocument()
    socket().fire('team:answer', { teamId: 'team-1', questionId: 'fermi-200', text: '70k' })
    socket().fire('team:answer', { teamId: 'team-2', questionId: 'fermi-200', text: '5k' })
    expect(within(dialog()).queryByRole('figure', { name: /Guesses compared/ })).not.toBeInTheDocument()
    socket().fire('team:answer', { teamId: 'team-3', questionId: 'fermi-200', text: '70k' })

    expect(within(dialog()).getByRole('figure', { name: 'Guesses compared with the answer, 51.1K' })).toBeInTheDocument()
    expect(lastView().question?.verdicts?.['team-1']).toMatchObject({ correct: true, points: 200 })
    expect(lastView().question?.verdicts?.['team-3']).toMatchObject({ correct: true, points: 200 })
    expect(within(dialog()).queryByRole('button', { name: /Give out points/ })).not.toBeInTheDocument()

    await user.keyboard(' ')
    expect(teamCard('Team Grinch')).toHaveAccessibleName(/^Team Grinch: 200 points/)
    expect(teamCard('Team Mistletoe')).toHaveAccessibleName(/^Team Mistletoe: 200 points/)
    expect(teamCard('Team Eggnog')).toHaveAccessibleName('Team Eggnog: 0 points')
  })

  it('shows a phone dot on the scoreboard for connected teams', async () => {
    await startOnline()
    socket().fire('presence', ['team-1'])
    expect(teamCard('Team Grinch').querySelector('.team__phone')).not.toBeNull()
    expect(teamCard('Team Eggnog').querySelector('.team__phone')).toBeNull()
  })
})

describe('Sled Run', () => {
  const answer = (teamId: string, questionId: string, text: string) =>
    socket().fire('team:answer', { teamId, questionId, text })
  const command = (c: Parameters<FakeSocket['fire']>[1]) => socket().fire('remote:command', c)
  const board = () => within(dialog()).getByRole('list', { name: 'Sled race' })
  const card = (name: string) => within(board()).getByText(name).closest('li') as HTMLElement

  it('opens on the Sled Race intro, then the host starts it', async () => {
    const user = await startOnline()
    await user.click(screen.getByRole('button', { name: 'Tricky Games for 100' }))
    expect(within(dialog()).getByRole('heading', { name: 'Sled Race' })).toBeInTheDocument()
    expect(within(dialog()).getByRole('list', { name: 'How to play' })).toHaveTextContent('Most points after 4 races wins 100.')
    expect(within(dialog()).getByText('Get ready')).toBeInTheDocument()
    expect(lastView().question).toMatchObject({ prompt: 'Sled Race', inputMode: 'none', sled: { intro: true } })
    expect(JSON.stringify(lastView())).not.toContain('reindeer')

    command({ type: 'sled-start' })
    expect(within(dialog()).getByText("Name one of Santa's reindeer.")).toBeInTheDocument()
    expect(within(dialog()).getByText('Race 1 of 4 on the Matterhorn')).toBeInTheDocument()
    expect(lastView().question).toMatchObject({ inputMode: 'text', sled: { intro: false } })
  })

  it('is a simple screen while answering: question, timer, hill, and who has answered', async () => {
    const user = await startOnline()
    await user.click(screen.getByRole('button', { name: 'Tricky Games for 100' }))
    command({ type: 'sled-start' })
    expect(within(dialog()).getAllByText('Sled Race').length).toBeGreaterThan(0)
    expect(within(dialog()).getByRole('img', { name: /Sled Run mountain/ })).toBeInTheDocument()
    expect(within(dialog()).getByText('Race 1 of 4 on the Matterhorn')).toBeInTheDocument()
    expect(within(dialog()).queryByRole('button', { name: /send|next|allow|give|reveal/i })).not.toBeInTheDocument()

    answer('team-1', 'tricky-100#0', 'Blitzen')
    answer('team-1', 'tricky-100#0', 'changed my mind')
    expect(card('Team Grinch')).toHaveTextContent('✓ Locked in')
    expect(card('Team Eggnog')).toHaveTextContent('Thinking…')
    expect(JSON.stringify(lastView())).not.toContain('Blitzen')
  })

  it('keeps answers hidden after time is up, then reveals one team at a time', async () => {
    const user = await startOnline()
    await user.click(screen.getByRole('button', { name: 'Tricky Games for 100' }))
    command({ type: 'sled-start' })
    answer('team-1', 'tricky-100#0', 'Blitzen')
    answer('team-2', 'tricky-100#0', 'Rudolph')
    answer('team-3', 'tricky-100#0', 'Frosty')

    command({ type: 'reveal' })
    expect(within(dialog()).getByText("Time's up")).toBeInTheDocument()
    expect(within(board()).getAllByText('Answer hidden')).toHaveLength(3)
    expect(lastView().question?.verdicts).toEqual({})
    expect(JSON.stringify(lastView())).not.toContain('Blitzen')

    command({ type: 'sled-show' })
    expect(card('Team Grinch')).toHaveTextContent('Blitzen')
    expect(card('Team Grinch')).toHaveTextContent('Double Black! 100 pts')
    expect(card('Team Eggnog')).toHaveTextContent('Answer hidden')
    expect(lastView().question?.sled?.points).toEqual({ 'team-1': 100, 'team-2': 0, 'team-3': 0 })
    expect(Object.keys(lastView().question?.verdicts ?? {})).toEqual(['team-1'])

    command({ type: 'sled-next' })
    expect(within(dialog()).getByText('Race 1 of 4 on the Matterhorn')).toBeInTheDocument()

    command({ type: 'sled-show' })
    command({ type: 'sled-show' })
    expect(card('Team Eggnog')).toHaveTextContent('Bunny Hill! 10 pts')
    expect(card('Team Mistletoe')).toHaveTextContent('Wipeout! Not on the trail map')

    command({ type: 'sled-rate', teamId: 'team-3', tier: 'blue' })
    expect(card('Team Mistletoe')).toHaveTextContent('Blue! 60 pts')

    command({ type: 'sled-next' })
    expect(lastView().question).toMatchObject({ id: 'tricky-100#1', revealed: false })
    expect(within(dialog()).getByText('Race 2 of 4 on Mont Blanc')).toBeInTheDocument()
    answer('team-1', 'tricky-100#0', 'late answer for the old run')
    expect(card('Team Grinch')).toHaveTextContent('Thinking…')
  })

  it('gives the whole tile to the most points after the last race', async () => {
    const user = await startOnline()
    await user.click(screen.getByRole('button', { name: 'Tricky Games for 100' }))
    await user.keyboard(' ')
    answer('team-2', 'tricky-100#0', 'Blitzen')
    // Each run with Space: close answering, reveal three teams, then the next run.
    for (let run = 1; run <= 4; run += 1) {
      for (let press = 0; press < 5; press += 1) await user.keyboard(' ')
    }
    const final = within(dialog()).getByRole('list', { name: 'Final standings' })
    expect(within(final).getAllByRole('listitem')[0]).toHaveTextContent('Team Eggnog100 ptsWins 100')
    expect(lastView().question).toMatchObject({ id: 'tricky-100#results', revealed: true })

    await user.keyboard(' ')
    expect(teamCard('Team Eggnog')).toHaveAccessibleName('Team Eggnog: 100 points, in the lead')
    expect(screen.getByLabelText('Tricky Games for 100: won by Team Eggnog')).toBeInTheDocument()

    // Undo re-opens the tile with the finished standings intact, so it can be re-awarded.
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await user.click(screen.getByRole('button', { name: 'Tricky Games for 100' }))
    expect(within(dialog()).getByRole('list', { name: 'Final standings' })).toBeInTheDocument()
  })

  it('stops the timer and music as soon as every team has locked in', async () => {
    const user = await startOnline()
    await user.click(screen.getByRole('button', { name: 'Tricky Games for 100' }))
    command({ type: 'sled-start' })
    answer('team-1', 'tricky-100#0', 'Blitzen')
    answer('team-2', 'tricky-100#0', 'Rudolph')
    expect(lastView().question).toMatchObject({ revealed: false })
    expect(within(dialog()).getByRole('button', { name: /Pause timer/ })).toBeInTheDocument()

    answer('team-3', 'tricky-100#0', 'Frosty')
    expect(lastView().question).toMatchObject({ id: 'tricky-100#0', revealed: true })
    expect(within(dialog()).getByText("Time's up")).toBeInTheDocument()
    expect(within(dialog()).queryByRole('button', { name: /timer/i })).not.toBeInTheDocument()
    expect(within(board()).getAllByText('Answer hidden')).toHaveLength(3)
  })

  it('closes answering automatically when the run timer runs out', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const user = await startOnline()
      await user.click(screen.getByRole('button', { name: 'Tricky Games for 100' }))
      command({ type: 'sled-start' })
      answer('team-2', 'tricky-100#0', 'Vixen')
      await act(async () => {
        vi.advanceTimersByTime(30_000)
      })
      expect(lastView().question).toMatchObject({ id: 'tricky-100#0', revealed: true })
      expect(card('Team Eggnog')).toHaveTextContent('Answer hidden')
      command({ type: 'sled-show' })
      command({ type: 'sled-show' })
      expect(card('Team Eggnog')).toHaveTextContent('Blue! 60 pts')
    } finally {
      vi.useRealTimers()
    }
  })

  it('closes with no points when nobody leaves the summit', async () => {
    const user = await startOnline()
    await user.click(screen.getByRole('button', { name: 'Tricky Games for 100' }))
    await user.keyboard(' ')
    for (let run = 1; run <= 4; run += 1) {
      for (let press = 0; press < 5; press += 1) await user.keyboard(' ')
    }
    await user.keyboard(' ')
    expect(screen.getByLabelText('Tricky Games for 100: nobody scored')).toBeInTheDocument()
  })
})

describe('more than one TV screen', () => {
  it('stops a replaced screen from sending anything, and lets it take the game back', async () => {
    const user = renderOnline()
    await user.click(screen.getByRole('button', { name: 'Start the game' }))
    await user.click(screen.getByRole('button', { name: 'General Trivia for 100' }))
    socket().fire('host:replaced')
    expect(screen.getByRole('alertdialog', { name: 'Another screen is running the game' })).toBeInTheDocument()
    // Nothing keeps running here: no question, so no timer or music.
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /timer/i })).not.toBeInTheDocument()

    // A replaced screen doesn't grab the game back when it reconnects.
    const hellos = socket().count('host:hello')
    socket().fire('disconnect')
    socket().fire('connect')
    expect(socket().count('host:hello')).toBe(hellos)

    await user.click(screen.getByRole('button', { name: 'Run the game on this screen instead' }))
    expect(socket().count('host:hello')).toBe(hellos + 1)
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('follows the game when another TV tab saves it', () => {
    renderOnline()
    expect(screen.getByRole('button', { name: 'Start the game' })).toBeInTheDocument()
    const other = { ...JSON.parse(localStorage.getItem('tell-a-hoe:game:v1') ?? '{}'), phase: 'playing' }
    act(() => {
      localStorage.setItem('tell-a-hoe:game:v1', JSON.stringify(other))
      window.dispatchEvent(new StorageEvent('storage', { key: 'tell-a-hoe:game:v1' }))
    })
    expect(screen.getByRole('button', { name: 'General Trivia for 100' })).toBeInTheDocument()
  })
})

describe('Daily Tens (Tricky Games 200)', () => {
  const guess = (teamId: string, text: string) => socket().fire('team:answer', { teamId, questionId: 'tricky-200', text })
  const command = (c: Parameters<FakeSocket['fire']>[1]) => socket().fire('remote:command', c)
  const team = (name: string) => within(dialog()).getByRole('listitem', { name: new RegExp(`^${name}:`) })

  it('ignores guesses until started, then fills slots, takes lives, and the first to ten wins', async () => {
    const user = await startOnline()
    await user.click(screen.getByRole('button', { name: 'Tricky Games for 200' }))
    expect(within(dialog()).getByRole('heading', { name: 'Most Popular Cocktails' })).toBeInTheDocument()
    expect(within(dialog()).getByText('Get ready')).toBeInTheDocument()
    // Before the round: how to play, with an example phone showing the lock-in step.
    expect(within(dialog()).getByRole('list', { name: 'How to play' })).toHaveTextContent('Nothing counts until you do!')
    expect(within(dialog()).getByRole('figure', { name: 'Example phone' })).toHaveTextContent('Piña Colada')
    // Guesses before the start don't count.
    guess('team-1', 'Margarita')
    expect(lastView().question?.tens?.teams['team-1']?.found).toEqual([])

    command({ type: 'tens-start' })
    expect(lastView().question).toMatchObject({ kind: 'tens', inputMode: 'text', tens: { started: true } })
    // Phones always get the full list for their dropdown.
    expect(lastView().question?.tens?.wordBank).toContain('Piña Colada')
    guess('team-1', 'Margarita')
    guess('team-1', 'mule')
    guess('team-2', 'Negroni')
    guess('team-2', 'negroni')
    expect(team('Team Grinch')).toHaveAccessibleName('Team Grinch: 2 of 10 found, 3 lives left')
    expect(team('Team Eggnog')).toHaveAccessibleName('Team Eggnog: 0 of 10 found, 2 lives left')
    // The TV never shows the answers while the round is on.
    expect(within(dialog()).queryByText('Margarita')).not.toBeInTheDocument()

    for (const drink of ['Martini', 'Espresso Martini', 'Old Fashioned', 'Mojito', 'Long Island', 'Aperol Spritz', 'Mimosa', 'Bellini']) {
      guess('team-1', drink)
    }
    expect(within(dialog()).getByText('Team Grinch found all ten first!')).toBeInTheDocument()
    expect(within(dialog()).getAllByText('Long Island Iced Tea').length).toBeGreaterThan(0)
    expect(lastView().question?.tens).toMatchObject({ over: true, winners: ['team-1'] })
    guess('team-3', 'Martini')
    expect(team('Team Mistletoe')).toHaveAccessibleName('Team Mistletoe: 0 of 10 found, 3 lives left')

    await user.keyboard(' ')
    expect(teamCard('Team Grinch')).toHaveAccessibleName('Team Grinch: 200 points, in the lead')
    expect(screen.getByLabelText('Tricky Games for 200: won by Team Grinch')).toBeInTheDocument()
  })

  it('gives out the points when the host goes back to the board after a win', async () => {
    const user = await startOnline()
    await user.click(screen.getByRole('button', { name: 'Tricky Games for 200' }))
    command({ type: 'tens-start' })
    guess('team-2', 'Mojito')
    command({ type: 'tens-end' })
    command({ type: 'back' })
    expect(screen.getByLabelText('Tricky Games for 200: won by Team Eggnog')).toBeInTheDocument()
    expect(teamCard('Team Eggnog')).toHaveAccessibleName('Team Eggnog: 200 points, in the lead')
  })

  it('still just goes back (no points) if the round is not over', async () => {
    const user = await startOnline()
    await user.click(screen.getByRole('button', { name: 'Tricky Games for 200' }))
    command({ type: 'tens-start' })
    guess('team-2', 'Mojito')
    command({ type: 'back' })
    expect(screen.getByRole('button', { name: 'Tricky Games for 200' })).toBeInTheDocument()
    expect(teamCard('Team Eggnog')).toHaveAccessibleName('Team Eggnog: 0 points')
  })

  it('lets the host end it early, and the most found wins', async () => {
    const user = await startOnline()
    await user.click(screen.getByRole('button', { name: 'Tricky Games for 200' }))
    command({ type: 'tens-start' })
    guess('team-3', 'Mojito')
    command({ type: 'tens-end' })
    expect(within(dialog()).getByText('Team Mistletoe found the most!')).toBeInTheDocument()
    command({ type: 'give-out' })
    expect(teamCard('Team Mistletoe')).toHaveAccessibleName('Team Mistletoe: 200 points, in the lead')
  })
})
