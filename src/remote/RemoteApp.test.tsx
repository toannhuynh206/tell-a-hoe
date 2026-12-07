import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RemoteView } from '../shared/protocol'
import type { FakeSocket } from '../test/fakeSocket'
import { RemoteApp } from './RemoteApp'

const KEY = 'a1'.repeat(16)
const party = vi.hoisted(() => ({ sockets: [] as FakeSocket[], ok: true }))
vi.mock('../party/client', async () => {
  const { FakeSocket } = await import('../test/fakeSocket')
  return {
    createPartySocket: () => {
      const socket = new FakeSocket({ 'remote:hello': () => ({ ok: party.ok }) })
      party.sockets.push(socket)
      return socket
    },
  }
})

const socket = () => party.sockets[party.sockets.length - 1]
const sent = () => socket().emitted.filter((e) => e.event === 'remote:command').map((e) => e.args[0])

const teams = [
  { id: 'team-1', name: 'Elves', score: 0 },
  { id: 'team-2', name: 'Reindeer', score: 100 },
  { id: 'team-3', name: 'Grinches', score: 0 },
]

const base: RemoteView = {
  phase: 'playing',
  teams,
  pickerId: 'team-2',
  soundOn: true,
  tvSoundBlocked: false,
  canUndo: true,
  bonus: [{ id: 'fermi-100', category: 'Christmas Estimations', value: 100, used: false }],
  board: [
    {
      title: 'General Trivia',
      tiles: [
        { id: 'trivia-100', value: 100, used: true },
        { id: 'trivia-200', value: 200, used: false },
      ],
    },
  ],
  question: null,
}

type Q = NonNullable<RemoteView['question']>
const question = (overrides: Partial<Q> = {}): Q => ({
  id: 'trivia-200',
  kind: 'standard',
  category: 'General Trivia',
  value: 200,
  prompt: 'Which country sends London a tree?',
  answer: 'Norway',
  notes: [],
  revealed: false,
  answerOrder: ['team-2', 'team-3', 'team-1'],
  answering: 'team-2',
  missed: [],
  submissions: {},
  timer: { running: true, remaining: 24 },
  autoAwards: [],
  tens: null,
  crack: null,
  bars: null,
  sled: null,
  ...overrides,
})

function openRemote(search = `?key=${KEY}`) {
  window.history.replaceState(null, '', `/remote${search}`)
  const user = userEvent.setup()
  render(<RemoteApp />)
  return user
}

function connected(view: RemoteView = base) {
  const user = openRemote()
  socket().fire('connect')
  socket().fire('remote:view', view)
  return user
}

beforeEach(() => {
  party.sockets = []
  party.ok = true
})

afterEach(() => window.history.replaceState(null, '', '/'))

describe('connecting', () => {
  it('asks for the QR when the link has no key', () => {
    openRemote('')
    expect(screen.getByRole('status')).toHaveTextContent(/QR code in the TV’s Phones panel/)
    expect(party.sockets).toHaveLength(0)
  })

  it('says when the link is out of date', () => {
    party.ok = false
    openRemote()
    socket().fire('connect')
    expect(screen.getByRole('status')).toHaveTextContent(/no longer valid/)
  })

  it('says when the game cannot be reached', () => {
    openRemote()
    socket().fire('connect_error', new Error('down'))
    expect(screen.getByRole('status')).toHaveTextContent(/Can't reach the game/)
  })

  it('greets the server with its key', () => {
    openRemote()
    socket().fire('connect')
    expect(socket().lastEmitted('remote:hello')).toEqual([{ key: KEY }])
    expect(screen.getByText('Waiting for the TV…')).toBeInTheDocument()
  })
})

describe('TV sound warning', () => {
  it('tells the host to click the TV when its browser is blocking sound', () => {
    connected({ ...base, tvSoundBlocked: true })
    expect(screen.getByRole('alert')).toHaveTextContent(/Click anywhere on the TV screen once/)
    socket().fire('remote:view', base)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('board controls', () => {
  it('starts the game from setup', async () => {
    const user = connected({ ...base, phase: 'setup', pickerId: null })
    await user.click(screen.getByRole('button', { name: 'Start the game' }))
    expect(sent()).toEqual([{ type: 'start-game' }])
  })

  it('opens presents, hands over the pick, toggles sound, undoes, and ends the game', async () => {
    const user = connected()
    expect(screen.getByRole('button', { name: 'General Trivia for 100' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'General Trivia for 200' }))
    await user.click(screen.getByRole('button', { name: 'Grinches' }))
    expect(screen.getByRole('button', { name: /Reindeer/ })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: 'Sound on' }))
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await user.click(screen.getByRole('button', { name: 'End game' }))
    expect(sent()).toEqual([
      { type: 'open', questionId: 'trivia-200' },
      { type: 'set-picker', teamId: 'team-3' },
      { type: 'sound' },
      { type: 'undo' },
      { type: 'end-game' },
    ])
  })

  it('returns to the board from the final scores', async () => {
    const user = connected({ ...base, phase: 'finished' })
    expect(screen.getByRole('list')).toHaveTextContent('Reindeer100')
    await user.click(screen.getByRole('button', { name: 'Back to the board' }))
    expect(sent()).toEqual([{ type: 'resume' }])
  })
})

describe('question controls', () => {
  it('shows the answer and runs the turn: pause music, wrong, correct, reveal, award, nobody, back', async () => {
    const user = connected({ ...base, question: question() })
    expect(screen.getByText('Norway')).toBeInTheDocument()
    expect(screen.getByText('Reindeer is answering')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Pause timer & music/ }))
    await user.click(screen.getByRole('button', { name: 'Wrong' }))
    await user.click(screen.getByRole('button', { name: 'Correct +200' }))
    await user.click(screen.getByRole('button', { name: 'Reveal answer' }))
    await user.click(within(screen.getByRole('group', { name: 'Award points' })).getByRole('button', { name: 'Elves +200' }))
    await user.click(screen.getByRole('button', { name: 'Nobody got it' }))
    await user.click(screen.getByRole('button', { name: 'Back to board' }))
    expect(sent()).toEqual([
      { type: 'timer' },
      { type: 'wrong', teamId: 'team-2' },
      { type: 'award', teamId: 'team-2' },
      { type: 'reveal' },
      { type: 'award', teamId: 'team-1' },
      { type: 'nobody' },
      { type: 'back' },
    ])
  })

  it('offers to start or restart a stopped timer, and hides it after the reveal', () => {
    connected({ ...base, question: question({ timer: { running: false, remaining: 24 } }) })
    expect(screen.getByRole('button', { name: /Start timer & music/ })).toBeInTheDocument()
    socket().fire('remote:view', { ...base, question: question({ timer: { running: false, remaining: 0 } }) })
    expect(screen.getByRole('button', { name: /Restart timer/ })).toBeInTheDocument()
    socket().fire('remote:view', { ...base, question: question({ revealed: true, answering: null }) })
    expect(screen.queryByRole('button', { name: /timer/i })).not.toBeInTheDocument()
  })

  it('shows Fermi guesses, reveals them, and gives out points', async () => {
    const fermi = question({ kind: 'fermi', answerOrder: [], answering: null, submissions: { 'team-1': '20m' } })
    const user = connected({ ...base, question: fermi })
    expect(screen.getByRole('list', { name: 'Team answers' })).toHaveTextContent('Elves20m')
    await user.click(screen.getByRole('button', { name: 'Reveal the guesses' }))
    socket().fire('remote:view', {
      ...base,
      question: { ...fermi, revealed: true, autoAwards: [{ teamId: 'team-1', value: 200 }] },
    })
    await user.click(screen.getByRole('button', { name: 'Give out points: Elves +200' }))
    expect(sent()).toEqual([{ type: 'reveal' }, { type: 'give-out' }])
  })

  it('awards an off-screen game from the remote', async () => {
    const kart = question({ kind: 'event', prompt: 'Beerio Kart', answer: 'Winner takes 400', value: 400, answerOrder: [], answering: null, timer: null })
    const user = connected({ ...base, question: kart })
    expect(screen.getByText('Who won?')).toBeInTheDocument()
    expect(screen.queryByText('Answer')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Grinches +400' }))
    await user.click(screen.getByRole('button', { name: 'Nobody won' }))
    expect(sent()).toEqual([{ type: 'award', teamId: 'team-3' }, { type: 'nobody' }])
  })

  it('starts the Sled Race from its intro', async () => {
    const intro = question({
      kind: 'sled',
      prompt: 'Sled Race',
      answerOrder: [],
      answering: null,
      sled: { run: 1, runs: 4, intro: true, finished: false, rateable: [], suggestions: [], shown: [], nextToShow: null },
    })
    const user = connected({ ...base, question: intro })
    expect(screen.getByText('General Trivia for 200')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Start the Sled Race' }))
    expect(sent()).toEqual([{ type: 'sled-start' }])
  })

  it('runs a Sled Run: end answering, reveal each team, score an unlisted answer, next run, payout', async () => {
    const sled = question({
      kind: 'sled',
      prompt: "Name one of Santa's reindeer.",
      answer: 'See the trail map',
      notes: ['Bunny Hill: Rudolph', 'Double Black Diamond: Blitzen, Olive'],
      answerOrder: [],
      answering: null,
      submissions: { 'team-1': 'Blitzen' },
      sled: { run: 1, runs: 4, intro: false, finished: false, rateable: [], suggestions: [], shown: [], nextToShow: null },
    })
    const user = connected({ ...base, question: sled })
    expect(screen.getByText('Race 1 of 4')).toBeInTheDocument()
    expect(screen.getByText('Double Black Diamond: Blitzen, Olive')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'End answering now' }))

    socket().fire('remote:view', {
      ...base,
      question: { ...sled, revealed: true, sled: { ...sled.sled!, nextToShow: 'team-1' } },
    })
    await user.click(screen.getByRole('button', { name: 'Reveal Elves’s answer' }))

    socket().fire('remote:view', {
      ...base,
      question: { ...sled, revealed: true, sled: { run: 4, runs: 4, intro: false, finished: false, rateable: [{ teamId: 'team-3', typed: 'Frosty', tier: null }], suggestions: [], shown: ['team-1', 'team-2', 'team-3'], nextToShow: null } },
    })
    // Not on the list: the host gives it a trail.
    await user.click(within(screen.getByRole('group', { name: "Score Grinches's answer" })).getByRole('button', { name: /Blue/ }))
    await user.click(screen.getByRole('button', { name: 'See the final standings' }))

    socket().fire('remote:view', {
      ...base,
      question: { ...sled, revealed: true, autoAwards: [], sled: { run: 4, runs: 4, intro: false, finished: true, rateable: [], suggestions: [], shown: [], nextToShow: null } },
    })
    await user.click(screen.getByRole('button', { name: 'Nobody left the summit' }))
    expect(sent()).toEqual([
      { type: 'reveal' },
      { type: 'sled-show' },
      { type: 'sled-rate', teamId: 'team-3', tier: 'blue' },
      { type: 'sled-next' },
      { type: 'nobody' },
    ])
  })
})

describe('Bar for Bar video controls', () => {
  const barsTurn = (video: { ready: boolean; playing: boolean; muted: boolean; volume: number; error: string | null } | null) =>
    question({
      kind: 'bars',
      prompt: 'Bar for Bar',
      answerOrder: [],
      answering: null,
      timer: null,
      bars: {
        started: true,
        finished: false,
        lyricsShown: false,
        canGoBack: false,
        totals: {},
        bonus: null,
        bonusVideo: null,
        turn: { level: 1, levels: 3, levelName: 'Christmas Songs', needsSpin: false, choices: [], points: 50, teamId: 'team-1', title: 'All I Want for Christmas Is You', artist: 'Mariah Carey', cue: '', lyrics: [], hasVideo: true, video },
      },
    })

  it('plays, mutes and pauses the TV video, with no lyrics box when the video has them', async () => {
    const user = connected({ ...base, question: barsTurn({ ready: true, playing: false, muted: false, volume: 80, error: null }) })
    expect(screen.queryByText('They need to sing')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pause' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Play' }))
    socket().fire('remote:view', { ...base, question: barsTurn({ ready: true, playing: true, muted: false, volume: 80, error: null }) })
    await user.click(screen.getByRole('button', { name: 'Mute' }))
    socket().fire('remote:view', { ...base, question: barsTurn({ ready: true, playing: true, muted: true, volume: 80, error: null }) })
    await user.click(screen.getByRole('button', { name: 'Pause' }))
    await user.click(screen.getByRole('button', { name: 'Unmute' }))
    expect(screen.getByText('Volume 80%')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Volume down' }))
    await user.click(screen.getByRole('button', { name: 'Volume up' }))
    expect(sent()).toEqual([
      { type: 'video', action: 'play' },
      { type: 'video', action: 'mute' },
      { type: 'video', action: 'pause' },
      { type: 'video', action: 'unmute' },
      { type: 'video', action: 'volume-down' },
      { type: 'video', action: 'volume-up' },
    ])
  })

  it('shows loading and error states', () => {
    connected({ ...base, question: barsTurn(null) })
    expect(screen.getByText('Loading the video on the TV…')).toBeInTheDocument()
    socket().fire('remote:view', { ...base, question: barsTurn({ ready: false, playing: false, muted: false, volume: 80, error: 'Blocked here.' }) })
    expect(screen.getByText('Blocked here.')).toBeInTheDocument()
  })
})

describe('bonus rounds', () => {
  it('opens a bonus round from its own list, and greys it out once played', async () => {
    const user = connected()
    const bonus = screen.getByRole('group', { name: 'Bonus rounds' })
    await user.click(within(bonus).getByRole('button', { name: 'Bonus: Christmas Estimations for 100' }))
    expect(sent()).toContainEqual({ type: 'open', questionId: 'fermi-100' })

    socket().fire('remote:view', { ...base, bonus: [{ ...base.bonus[0], used: true }] })
    expect(screen.getByRole('button', { name: 'Bonus: Christmas Estimations for 100' })).toBeDisabled()
  })
})
