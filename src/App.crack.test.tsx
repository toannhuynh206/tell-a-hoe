import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { raceProblem } from './game/mathRace'
import type { PublicView, RemoteCommand, RemoteView } from './shared/protocol'
import type { FakeSocket } from './test/fakeSocket'

vi.mock('./effects/celebrate', () => ({ burstFrom: vi.fn(), celebrateWinner: vi.fn(), originOf: vi.fn() }))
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
vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn(async () => 'data:image/png;base64,QR') } }))

const party = vi.hoisted(() => ({ sockets: [] as FakeSocket[] }))
vi.mock('./party/client', async () => {
  const { FakeSocket } = await import('./test/fakeSocket')
  return {
    createPartySocket: () => {
      const socket = new FakeSocket({ 'host:hello': { ok: true, joinUrl: 'http://192.168.1.20:3000/play', remoteUrl: 'http://x/remote#k' } })
      party.sockets.push(socket)
      return socket
    },
  }
})

beforeEach(() => {
  party.sockets = []
  localStorage.clear()
  vi.clearAllMocks()
})

const socket = () => party.sockets[party.sockets.length - 1]
const lastView = () => socket().lastEmitted('host:view')?.[0] as PublicView
const lastRemote = () => socket().lastEmitted('host:remote-view')?.[0] as RemoteView
const dialog = () => screen.getByRole('dialog')
const teamCard = (name: string) => screen.getByRole('article', { name: new RegExp(`^${name}:`) })
const command = (c: RemoteCommand) => act(() => socket().fire('remote:command', c))
const answer = (teamId: string, subject: string, text: string) =>
  act(() => socket().fire('team:answer', { teamId, questionId: `trivia-100:${subject}`, text }))
const answerAll = async (teamId: string, texts: readonly string[]) => {
  for (const [i, subject] of ['math', 'science', 'geography', 'history'].entries()) await answer(teamId, subject, texts[i])
}

/** The 100 is a bonus round (off the TV board), so it's opened from the remote, like the host does. */
async function openTriviaCrack(questionId = 'trivia-100') {
  const user = userEvent.setup()
  render(<App />)
  socket().fire('connect')
  await user.click(screen.getByRole('button', { name: 'Start the game' }))
  await command({ type: 'open', questionId })
  return user
}

describe('Trivia Crack', () => {
  it('opens on the rules the first time, with the four buddies, and hides the questions from phones', async () => {
    await openTriviaCrack()
    expect(within(dialog()).getByRole('list', { name: 'How to play' })).toHaveTextContent('Missed one? It trickles down')
    expect(within(dialog()).getByRole('list', { name: 'The subjects' })).toHaveTextContent('DigitMath · 25')
    expect(lastView().question?.crack).toMatchObject({ stage: 'ready', intro: true })
    expect(JSON.stringify(lastView())).not.toContain('28 yards')
    expect(lastRemote().question?.crack).toMatchObject({ stage: 'ready', intro: true })
  })

  it('plays a whole round: answers, music, calls, trickle-down reveals, and the payout', async () => {
    const user = await openTriviaCrack()
    await command({ type: 'crack-start' })
    expect(within(dialog()).getByText(/How many feet are in 28 yards/)).toBeInTheDocument()
    expect(music.startThinkingMusic).toHaveBeenCalledTimes(1)
    expect(lastView().question).toMatchObject({ inputMode: 'text' })

    // Team Grinch picked, so it goes first, then Eggnog, then Mistletoe.
    await answerAll('team-1', ['36', 'Oxygen', 'Pacific', 'Washington'])
    expect(sounds.playLockIn).toHaveBeenCalledTimes(1)
    expect(within(dialog()).getByRole('list', { name: 'Locked in' })).toHaveTextContent('Team Grinch: Locked in ✓')
    await answerAll('team-2', ['35', 'CO2', 'Atlantic', 'Lincoln'])
    await answer('team-3', 'math', '36')
    await command({ type: 'crack-close' })
    expect(music.stopThinkingMusic).toHaveBeenCalled()
    // Mistletoe left three blank, so those count as wrong without a call.
    expect(lastRemote().question?.crack?.rounds[1].marks).toEqual({ 'team-1': null, 'team-2': null, 'team-3': false })

    // Can't reveal Math until Grinch (first in turn) has been called.
    expect(lastRemote().question?.crack).toMatchObject({ stage: 'judging', next: 0, canReveal: false })
    await command({ type: 'crack-mark', subject: 'math', teamId: 'team-1', correct: true })
    await command({ type: 'crack-reveal' })
    expect(within(dialog()).getByRole('listitem', { name: 'Math for 25' })).toHaveTextContent('Team Grinch snags 25!')
    expect(sounds.playCorrect).toHaveBeenCalledWith(25)

    // Science: Grinch wrong, Eggnog right: it trickles down to Eggnog.
    await command({ type: 'crack-mark', subject: 'science', teamId: 'team-1', correct: false })
    await command({ type: 'crack-mark', subject: 'science', teamId: 'team-2', correct: true })
    await user.keyboard(' ')
    expect(within(dialog()).getByRole('listitem', { name: 'Science for 25' })).toHaveTextContent('Team Eggnog snags 25!')
    expect(lastView().question?.crack?.subjects[1]).toMatchObject({ answer: 'C₆H₁₂O₆', winner: 'team-2', revealed: true })

    // Geography: Grinch right. History: everyone wrong.
    await command({ type: 'crack-mark', subject: 'geography', teamId: 'team-1', correct: true })
    await command({ type: 'crack-reveal' })
    await command({ type: 'crack-mark', subject: 'history', teamId: 'team-1', correct: false })
    await command({ type: 'crack-mark', subject: 'history', teamId: 'team-2', correct: false })
    await command({ type: 'crack-reveal' })
    expect(within(dialog()).getByRole('listitem', { name: 'History for 25' })).toHaveTextContent('Nobody got it')
    expect(sounds.playWrong).toHaveBeenCalled()
    expect(within(dialog()).getByRole('list', { name: 'Points won' })).toHaveTextContent('Team Grinch: +50')
    expect(lastRemote().question?.autoAwards).toEqual([
      { teamId: 'team-1', value: 50 },
      { teamId: 'team-2', value: 25 },
    ])

    await command({ type: 'give-out' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(teamCard('Team Grinch')).toHaveAccessibleName(/Team Grinch: 50 points/)
    expect(teamCard('Team Eggnog')).toHaveAccessibleName(/Team Eggnog: 25 points/)
  })

  it('closes answering by itself once every team locks in, and skips the rules on the next tile', async () => {
    const user = await openTriviaCrack()
    await command({ type: 'crack-start' })
    for (const team of ['team-1', 'team-2', 'team-3']) await answerAll(team, ['a', 'b', 'c', 'd'])
    expect(lastRemote().question?.crack?.stage).toBe('judging')
    // Ignored once answering is closed.
    await answer('team-1', 'math', 'changed')
    expect(lastRemote().question?.crack?.rounds[0].answers['team-1']).toBe('a')

    await user.click(within(dialog()).getByRole('button', { name: 'Back to board' }))
    await user.click(screen.getByRole('button', { name: 'Trivia Crack for 200' }))
    expect(within(dialog()).queryByRole('list', { name: 'How to play' })).not.toBeInTheDocument()
    expect(within(dialog()).getByText('Four questions, 50 points each. Phones ready!')).toBeInTheDocument()
  })

  it('plays the 400: a route map, then the Math Ladder Daily Double', async () => {
    const user = await openTriviaCrack('trivia-400')
    expect(within(dialog()).getByRole('list', { name: 'The subjects' })).toHaveTextContent('Math Ladder · 300')
    await command({ type: 'crack-start' })
    const say = (teamId: string, subject: string, text: string) =>
      act(() => socket().fire('team:answer', { teamId, questionId: `trivia-400:${subject}`, text }))
    // Science, Geography and History are typed; the ladder comes last.
    for (const team of ['team-1', 'team-2', 'team-3']) {
      await say(team, 'science', team === 'team-2' ? 'Amino acids' : 'Nucleotides')
      await say(team, 'geography', 'Austria Hungary Romania Ukraine')
      await say(team, 'history', 'Benedict Arnold')
    }
    expect(lastRemote().question?.crack?.stage).toBe('judging')
    expect(lastRemote().question?.crack?.rounds[0]).toMatchObject({ aloud: false })

    await command({ type: 'crack-mark', subject: 'science', teamId: 'team-1', correct: false })
    await command({ type: 'crack-mark', subject: 'science', teamId: 'team-2', correct: true })
    await command({ type: 'crack-reveal' })
    await command({ type: 'crack-mark', subject: 'geography', teamId: 'team-1', correct: true })
    await command({ type: 'crack-reveal' })
    expect(within(dialog()).getByRole('figure', { name: 'The route' })).toHaveTextContent('Italy → Austria → Hungary → Romania → Ukraine')
    // Moving on closes the map.
    await command({ type: 'crack-mark', subject: 'history', teamId: 'team-1', correct: true })
    await command({ type: 'crack-reveal' })
    expect(within(dialog()).queryByRole('figure', { name: 'The route' })).not.toBeInTheDocument()

    // The ladder waits for the host, then climbs and slips on each phone's tries.
    expect(within(dialog()).getByRole('list', { name: 'Math Ladder rules' })).toBeInTheDocument()
    expect(lastView().question?.crack?.ladder).toMatchObject({ state: 'waiting' })
    await command({ type: 'crack-ladder-start' })
    expect(music.startRaceMusic).toHaveBeenCalledTimes(1)
    const attempt = (teamId: string, step: number, text: string) =>
      act(() => socket().fire('team:answer', { teamId, questionId: 'trivia-400:ladder', text: `${step}:${text}` }))
    const right = (step: number) => String(raceProblem('trivia-400', step).answer)
    await attempt('team-3', 0, right(0))
    await attempt('team-3', 1, right(1))
    await attempt('team-3', 2, '9999')
    await attempt('team-2', 0, right(0))
    const ladders = within(dialog()).getByRole('list', { name: 'Ladders' })
    expect(within(ladders).getByRole('listitem', { name: 'Team Mistletoe: 1 rungs, stuck' })).toBeInTheDocument()
    expect(within(ladders).getByRole('listitem', { name: 'Team Eggnog: 1 rungs' })).toBeInTheDocument()
    expect(JSON.stringify(lastView())).not.toContain(raceProblem('trivia-400', 2).text)
    expect(sounds.playClimb).toHaveBeenCalled()
    expect(sounds.playSlip).toHaveBeenCalledTimes(1)
    await attempt('team-3', 2, right(2))
    await command({ type: 'crack-ladder-end' })
    expect(music.stopRaceMusic).toHaveBeenCalled()

    // Mistletoe climbed highest (2): 300. Grinch took geography and history; Eggnog science.
    expect(within(dialog()).getByRole('listitem', { name: 'Math for 300' })).toHaveTextContent('Team Mistletoe snags 300!')
    expect(lastRemote().question?.autoAwards).toEqual([
      { teamId: 'team-1', value: 200 },
      { teamId: 'team-2', value: 100 },
      { teamId: 'team-3', value: 300 },
    ])
    await user.keyboard(' ')
    expect(teamCard('Team Mistletoe')).toHaveAccessibleName(/Team Mistletoe: 300 points/)
  })
})
