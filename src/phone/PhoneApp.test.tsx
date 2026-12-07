import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PublicQuestion, PublicView } from '../shared/protocol'
import type { FakeSocket } from '../test/fakeSocket'
import { PhoneApp } from './PhoneApp'
import { raceProblem } from '../game/mathRace'
import { createToken, loadOrCreateToken } from './token'

const party = vi.hoisted(() => ({ sockets: [] as FakeSocket[] }))
vi.mock('../party/client', async () => {
  const { FakeSocket } = await import('../test/fakeSocket')
  return {
    createPartySocket: () => {
      const socket = new FakeSocket({
        'phone:hello': { teamId: null },
        'phone:claim': ({ teamId }: { teamId: string }) => ({ ok: true, teamId }),
      })
      party.sockets.push(socket)
      return socket
    },
  }
})

beforeEach(() => {
  party.sockets = []
})

const socket = () => party.sockets[party.sockets.length - 1]

const teams = [
  { id: 'team-1', name: 'Elves', score: 300 },
  { id: 'team-2', name: 'Reindeer', score: 100 },
  { id: 'team-3', name: 'Grinches', score: 0 },
]

const view = (overrides: Partial<PublicView> = {}): PublicView => ({
  phase: 'playing',
  teams,
  pickerId: 'team-1',
  question: null,
  ...overrides,
})

const question = (overrides: Partial<PublicQuestion> = {}): PublicQuestion => ({
  id: 'q1',
  kind: 'standard',
  category: 'General Trivia',
  value: 200,
  prompt: 'Which country sends London a Christmas tree?',
  clues: [],
  unit: null,
  inputMode: 'none',
  revealed: false,
  answer: null,
  answerOrder: ['team-1', 'team-2', 'team-3'],
  answering: 'team-1',
  missed: [],
  submitted: [],
  verdicts: null,
  explanation: [],
  tens: null,
  crack: null,
  sled: null,
  ...overrides,
})

/** Renders the phone, connects, and joins team 2. */
async function joinAsReindeer(initial: PublicView = view()) {
  const user = userEvent.setup()
  render(<PhoneApp />)
  socket().fire('connect')
  socket().fire('view', initial)
  await user.click(screen.getByRole('button', { name: 'Reindeer' }))
  return user
}

describe('joining', () => {
  it('connects, greets the server with a saved token, and lets the captain pick a team', async () => {
    render(<PhoneApp />)
    expect(screen.getByText('Connecting to the game…')).toBeInTheDocument()
    socket().fire('connect')
    expect(socket().lastEmitted('phone:hello')?.[0]).toEqual({ token: expect.stringMatching(/^[0-9a-f]{32}$/) })
    expect(screen.getByText('Waiting for the host screen to open.')).toBeInTheDocument()

    socket().fire('view', view())
    await userEvent.setup().click(screen.getByRole('button', { name: 'Reindeer' }))
    expect(socket().lastEmitted('phone:claim')).toEqual([{ teamId: 'team-2' }])
    expect(screen.getByRole('heading', { name: 'Reindeer' })).toBeInTheDocument()
    expect(screen.getByText('#2 of 3')).toBeInTheDocument()
  })

  it('shows why a team could not be claimed', async () => {
    const user = userEvent.setup()
    render(<PhoneApp />)
    socket().setAck('phone:claim', { ok: false, reason: 'Another phone already has that team.' })
    socket().fire('connect')
    socket().fire('view', view())
    await user.click(screen.getByRole('button', { name: 'Elves' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Another phone already has that team.')
  })

  it('renames the team and can switch teams', async () => {
    const user = await joinAsReindeer(view({ phase: 'setup' }))
    expect(screen.getByText(/You're in!/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Rename' }))
    const field = screen.getByLabelText('Team name')
    await user.clear(field)
    await user.type(field, 'Sugar Plums{Enter}')
    expect(socket().lastEmitted('phone:rename')).toEqual([{ name: 'Sugar Plums' }])

    await user.click(screen.getByRole('button', { name: 'Switch team' }))
    expect(socket().count('phone:release')).toBe(1)
    socket().fire('session', { teamId: null })
    expect(screen.getByRole('heading', { name: 'Which team are you captaining?' })).toBeInTheDocument()
  })

  it('warns when the connection drops', async () => {
    await joinAsReindeer()
    socket().fire('disconnect')
    expect(screen.getByRole('status')).toHaveTextContent(/Can't reach the game/)
  })
})

describe('during a question', () => {
  it('shows whose pick it is on the board, and when it is this team’s turn to pick', async () => {
    await joinAsReindeer()
    expect(screen.getByText('Elves is picking a present.')).toBeInTheDocument()
    socket().fire('view', view({ pickerId: 'team-2' }))
    expect(screen.getByText(/Your team's pick!/)).toBeInTheDocument()
  })

  it('follows the answer order: waiting, next up, your turn, missed', async () => {
    await joinAsReindeer(view({ question: question() }))
    expect(screen.getByText("Elves is answering. You're next if they miss.")).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Buzz' })).not.toBeInTheDocument()

    socket().fire('view', view({ question: question({ answering: 'team-2', missed: ['team-1'] }) }))
    expect(screen.getByText('Your turn! Say your answer out loud.')).toBeInTheDocument()

    socket().fire('view', view({ question: question({ answering: 'team-3', missed: ['team-1', 'team-2'] }) }))
    expect(screen.getByText('Your team missed this one.')).toBeInTheDocument()

    socket().fire('view', view({ question: question({ answerOrder: ['team-3', 'team-1', 'team-2'], answering: 'team-3' }) }))
    expect(screen.getByText('Grinches is answering.')).toBeInTheDocument()

    socket().fire('view', view({ question: question({ answering: null }) }))
    expect(screen.getByText('Waiting for the host.')).toBeInTheDocument()
  })

  it('validates estimates and locks in one answer', async () => {
    const fermi = question({ id: 'f1', kind: 'fermi', inputMode: 'number', unit: 'trees', clues: ['Closest wins.'], answerOrder: [], answering: null })
    const user = await joinAsReindeer(view({ question: fermi }))
    const field = screen.getByLabelText(/Your estimate/)
    await user.type(field, 'loads')
    expect(screen.getByText('Use a number like 1200, 3.5k, or 2m.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Lock it in' })).toBeDisabled()

    await user.clear(field)
    await user.type(field, '25m{Enter}')
    expect(socket().lastEmitted('phone:answer')).toEqual([{ questionId: 'f1', text: '25m' }])
    expect(screen.getByText('Locked in: 25m')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /change/i })).not.toBeInTheDocument()
  })

  it('keeps the spelling word secret, then shows it after the reveal', async () => {
    const spelling = question({
      id: 's1',
      kind: 'spelling',
      prompt: null,
      clues: ['An evergreen plant hung in doorways.', 'He waited under the _____.'],
    })
    await joinAsReindeer(view({ question: spelling }))
    expect(screen.getByText('Listen for the word, then spell it out loud on your turn.')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()

    socket().fire('view', view({ question: { ...spelling, revealed: true, answer: 'mistletoe', answering: null } }))
    expect(screen.getByText('mistletoe')).toBeInTheDocument()
  })

  it('shows locked in if the host already has this team answer', async () => {
    await joinAsReindeer(view({ question: question({ kind: 'fermi', inputMode: 'number', submitted: ['team-2'] }) }))
    expect(screen.getByText('Locked in')).toBeInTheDocument()
  })
})

describe('Daily Tens on the phone', () => {
  const tensQuestion = (tens: Partial<NonNullable<PublicQuestion['tens']>> = {}) =>
    question({
      id: 'tens',
      kind: 'tens',
      prompt: 'Most Popular Cocktails',
      inputMode: 'text',
      answerOrder: [],
      answering: null,
      tens: {
        started: true,
        size: 10,
        lives: 3,
        wordBank: ['Mimosa', 'Mojito', 'Moscow Mule', 'Negroni'],
        over: false,
        winners: [],
        list: null,
        teams: { 'team-2': { found: [{ rank: 3, text: 'Moscow Mule' }], livesLeft: 2, finished: false, out: false } },
        ...tens,
      },
    })

  it('waits for the host to start', async () => {
    await joinAsReindeer(view({ question: tensQuestion({ started: false }) }))
    expect(screen.getByText('Daily Tens is about to start!')).toBeInTheDocument()
  })

  it('sends many guesses, shows found slots and lives', async () => {
    const user = await joinAsReindeer(view({ question: tensQuestion() }))
    expect(screen.getByText('1/10 found')).toBeInTheDocument()
    expect(screen.getByLabelText('2 lives left')).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Your list' })).toHaveTextContent('3Moscow Mule')
    // Tap a drink, then lock it in.
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    const lock = screen.getByRole('button', { name: 'Lock it in' })
    expect(lock).toBeDisabled()
    await user.click(screen.getByRole('radio', { name: 'Mojito' }))
    expect(screen.getByRole('radio', { name: 'Mojito' })).toBeChecked()
    expect(socket().count('phone:answer')).toBe(0)
    await user.click(screen.getByRole('button', { name: 'Lock in Mojito' }))
    await user.click(screen.getByRole('radio', { name: 'Mimosa' }))
    await user.click(screen.getByRole('button', { name: 'Lock in Mimosa' }))
    expect(socket().emitted.filter((e) => e.event === 'phone:answer').map((e) => e.args[0])).toEqual([
      { questionId: 'tens', text: 'Mojito' },
      { questionId: 'tens', text: 'Mimosa' },
    ])
    expect(screen.getByRole('button', { name: 'Lock it in' })).toBeDisabled()
    expect(screen.getAllByRole('radio').filter((r) => (r as HTMLInputElement).checked)).toHaveLength(0)
  })

  it('filters the drinks as they type, but still needs a tap and Lock it in', async () => {
    const user = await joinAsReindeer(view({ question: tensQuestion() }))
    await user.type(screen.getByRole('searchbox', { name: 'Search drinks' }), 'MO')
    expect(screen.getAllByRole('radio').map((r) => r.getAttribute('value'))).toEqual(['Mimosa', 'Mojito', 'Moscow Mule'])
    expect(socket().count('phone:answer')).toBe(0)
    await user.clear(screen.getByRole('searchbox', { name: 'Search drinks' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search drinks' }), 'zzz')
    expect(screen.queryAllByRole('radio')).toHaveLength(0)
    expect(screen.getByText('No drinks match "zzz"')).toBeInTheDocument()
    await user.clear(screen.getByRole('searchbox', { name: 'Search drinks' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search drinks' }), 'neg')
    await user.click(screen.getByRole('radio', { name: 'Negroni' }))
    await user.click(screen.getByRole('button', { name: 'Lock in Negroni' }))
    expect(socket().emitted.filter((e) => e.event === 'phone:answer').map((e) => e.args[0])).toEqual([{ questionId: 'tens', text: 'Negroni' }])
    // The search clears for the next guess.
    expect(screen.getByRole('searchbox', { name: 'Search drinks' })).toHaveValue('')
    expect(screen.getAllByRole('radio')).toHaveLength(4)
  })

  it('greys out answers the team already found', async () => {
    await joinAsReindeer(view({ question: tensQuestion() }))
    expect(screen.getByRole('radio', { name: 'Moscow Mule (found)' })).toBeDisabled()
    expect(screen.getByRole('radio', { name: 'Negroni' })).toBeEnabled()
  })

  it('shows when the team is out, and the result and full list at the end', async () => {
    await joinAsReindeer(view({ question: tensQuestion({ teams: { 'team-2': { found: [], livesLeft: 0, finished: false, out: true } } }) }))
    expect(screen.getByText('Out of lives! Watch the others.')).toBeInTheDocument()
    expect(screen.queryByRole('radiogroup', { name: 'Your guess' })).not.toBeInTheDocument()
    const list = Array.from({ length: 10 }, (_, i) => `Drink ${i + 1}`)
    socket().fire('view', view({ question: tensQuestion({ over: true, winners: ['team-1'], list }) }))
    expect(screen.getByText('Elves won')).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Your list' })).toHaveTextContent('Drink 10')
  })
})

describe('Trivia Crack on the phone', () => {
  type Crack = NonNullable<PublicQuestion['crack']>
  const SUBJECTS = [
    { subject: 'math', label: 'Math', aloud: false, points: 25, ladder: false, winners: [] as string[], prompt: 'What is 6 × 7?' },
    { subject: 'science', label: 'Science', aloud: false, points: 25, ladder: false, winners: [] as string[], prompt: 'What is the chemical symbol for gold?' },
    { subject: 'geography', label: 'Geography', aloud: false, points: 25, ladder: false, winners: [] as string[], prompt: 'What is the capital of Australia?' },
    { subject: 'history', label: 'History', aloud: false, points: 25, ladder: false, winners: [] as string[], prompt: 'Who was the first US president?' },
  ] as const
  const crackQuestion = (crack: Partial<Crack> = {}) =>
    question({
      id: 'trivia-100',
      kind: 'crack',
      prompt: 'Trivia Crack',
      inputMode: 'text',
      answerOrder: ['team-2', 'team-3', 'team-1'],
      answering: null,
      crack: {
        stage: 'answering',
        intro: false,
        piece: 25,
        subjects: SUBJECTS.map((s) => ({ ...s, answer: null, winner: null, revealed: false })),
        locked: [],
        ladder: null,
        totals: { 'team-1': 0, 'team-2': 0, 'team-3': 0 },
        ...crack,
      },
    })

  it('waits for the host to start', async () => {
    await joinAsReindeer(view({ question: crackQuestion({ stage: 'ready', subjects: SUBJECTS.map((s) => ({ ...s, prompt: null, answer: null, winner: null, revealed: false })) }) }))
    expect(screen.getByText('Trivia Crack is about to start!')).toBeInTheDocument()
    expect(screen.queryByText('What is 6 × 7?')).not.toBeInTheDocument()
  })

  it('takes all four answers, then locks them in together, each tagged with its subject', async () => {
    const user = await joinAsReindeer(view({ question: crackQuestion() }))
    const lock = screen.getByRole('button', { name: 'Lock it in' })
    await user.type(screen.getByRole('textbox', { name: 'Math: What is 6 × 7?' }), '42')
    await user.type(screen.getByRole('textbox', { name: 'Science: What is the chemical symbol for gold?' }), 'Au')
    await user.type(screen.getByRole('textbox', { name: 'Geography: What is the capital of Australia?' }), 'Canberra')
    expect(lock).toBeDisabled()
    await user.type(screen.getByRole('textbox', { name: 'History: Who was the first US president?' }), ' Washington ')
    await user.click(lock)
    expect(socket().emitted.filter((e) => e.event === 'phone:answer').map((e) => e.args[0])).toEqual([
      { questionId: 'trivia-100:math', text: '42' },
      { questionId: 'trivia-100:science', text: 'Au' },
      { questionId: 'trivia-100:geography', text: 'Canberra' },
      { questionId: 'trivia-100:history', text: 'Washington' },
    ])
    expect(screen.getByText('Locked in!')).toBeInTheDocument()
    expect(screen.getByText('Canberra')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('has nothing to type for an out-loud subject, and locks in the other three', async () => {
    const subjects = SUBJECTS.map((s) => ({ ...s, aloud: s.subject === 'science', answer: null, winner: null, revealed: false }))
    const user = await joinAsReindeer(view({ question: crackQuestion({ subjects }) }))
    expect(screen.queryByRole('textbox', { name: /^Science/ })).not.toBeInTheDocument()
    expect(screen.getByText('Out loud: send up your representative.')).toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: 'Math: What is 6 × 7?' }), '42')
    await user.type(screen.getByRole('textbox', { name: 'Geography: What is the capital of Australia?' }), 'Canberra')
    await user.type(screen.getByRole('textbox', { name: 'History: Who was the first US president?' }), 'Washington')
    await user.click(screen.getByRole('button', { name: 'Lock it in' }))
    expect(socket().emitted.filter((e) => e.event === 'phone:answer').map((e) => (e.args[0] as { questionId: string }).questionId)).toEqual([
      'trivia-100:math',
      'trivia-100:geography',
      'trivia-100:history',
    ])
    expect(screen.getByRole('list', { name: 'Your answers' })).toHaveTextContent('ScienceOut loud')
  })

  describe('the Math Ladder', () => {
    const ladderView = (state: 'waiting' | 'climbing' | 'over', over: Partial<NonNullable<Crack['ladder']>> = {}) =>
      crackQuestion({
        stage: state === 'over' ? 'done' : 'ladder',
        subjects: SUBJECTS.map((s) => ({ ...s, ladder: s.subject === 'math', points: s.subject === 'math' ? 300 : 100, answer: null, winner: null, revealed: s.subject !== 'math' })),
        ladder: { state, seconds: 60, points: 300, heights: {}, steps: {}, stuck: [], ...over },
      })

    it('asks for the fastest math person before the clock starts', async () => {
      await joinAsReindeer(view({ question: ladderView('waiting') }))
      expect(screen.getByText('Daily Double: Math Ladder!')).toBeInTheDocument()
      expect(screen.getByText(/Hand this phone to your fastest math person/)).toBeInTheDocument()
    })

    it('shows one sum at a time: a right answer moves straight on, a wrong one stays put', async () => {
      const user = await joinAsReindeer(view({ question: ladderView('climbing') }))
      const first = raceProblem('trivia-100', 0)
      expect(screen.getByText(`${first.text} =`)).toBeInTheDocument()
      const box = screen.getByRole('textbox', { name: 'Your answer' })
      await user.type(box, `${first.answer + 1}{Enter}`)
      expect(screen.getByText(`${first.text} =`)).toBeInTheDocument()
      expect(screen.getByText('Not quite. Try again!')).toBeInTheDocument()
      await user.type(box, `${first.answer}{Enter}`)
      expect(screen.getByText(`${raceProblem('trivia-100', 1).text} =`)).toBeInTheDocument()
      expect(box).toHaveValue('')
      expect(socket().emitted.filter((e) => e.event === 'phone:answer').map((e) => e.args[0])).toEqual([
        { questionId: 'trivia-100:ladder', text: `0:${first.answer + 1}` },
        { questionId: 'trivia-100:ladder', text: `0:${first.answer}` },
      ])
    })

    it('picks up from where the TV says the team is, after a refresh', async () => {
      await joinAsReindeer(view({ question: ladderView('climbing', { steps: { 'team-2': 7 }, heights: { 'team-2': 6 } }) }))
      expect(screen.getByText(`${raceProblem('trivia-100', 7).text} =`)).toBeInTheDocument()
      expect(screen.getByText('Rung 6')).toBeInTheDocument()
    })
  })

  it('shows each subject as it is revealed: the answer, and who snagged it', async () => {
    const revealed = SUBJECTS.map((s, i) => ({
      ...s,
      answer: ['42', 'Au', 'Canberra', null][i],
      winner: ['team-2', 'team-3', null, null][i],
      winners: [['team-2'], ['team-3'], [], []][i],
      revealed: i < 3,
    }))
    await joinAsReindeer(view({ question: crackQuestion({ stage: 'judging', locked: ['team-2'], subjects: revealed, totals: { 'team-1': 0, 'team-2': 25, 'team-3': 25 } }) }))
    const results = screen.getByRole('list', { name: 'Results' })
    expect(results).toHaveTextContent('Math42You snagged it! +25')
    expect(results).toHaveTextContent('ScienceAuGrinches got it')
    expect(results).toHaveTextContent('GeographyCanberraNobody got it')
    expect(results).toHaveTextContent('HistoryWatch the TV…')
    expect(screen.getByText(/Your Trivia Crack points/)).toHaveTextContent('Your Trivia Crack points: 25')
  })
})

describe('off-screen games', () => {
  it('shows the game title and rules', async () => {
    const kart = question({ kind: 'event', prompt: 'Beerio Kart', clues: ['One racer per team.'], answerOrder: [], answering: null })
    await joinAsReindeer(view({ question: kart }))
    expect(screen.getByText('Beerio Kart')).toBeInTheDocument()
    expect(screen.getByText('One racer per team.')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })
})

describe('napkin math', () => {
  it('shows how to estimate a Fermi answer once it is revealed', async () => {
    const fermi = question({
      kind: 'fermi',
      inputMode: 'number',
      answerOrder: [],
      answering: null,
      revealed: true,
      answer: 'About 25 million trees',
      explanation: ['About 330 million people in the U.S.', '÷ 2.5 people per home ≈ 130 million homes'],
    })
    await joinAsReindeer(view({ question: fermi }))
    const napkin = screen.getByRole('list', { name: 'Napkin math' })
    expect(napkin).toHaveTextContent('About 330 million people in the U.S.')
  })
})

describe('end of game', () => {
  it('shows the final standings and place', async () => {
    await joinAsReindeer(view({ phase: 'finished' }))
    expect(screen.getByText('You finished #2')).toBeInTheDocument()
    socket().fire('view', view({ phase: 'finished', teams: [{ ...teams[1], score: 999 }, teams[0], teams[2]] }))
    expect(screen.getByText('You won!')).toBeInTheDocument()
  })
})

describe('practice phones', () => {
  afterEach(() => window.history.replaceState(null, '', '/'))

  it('auto-joins the team in the link, with its own identity per practice player', async () => {
    window.history.replaceState(null, '', '/play?player=2&team=team-3')
    render(<PhoneApp />)
    socket().fire('connect')
    expect(socket().lastEmitted('phone:claim')).toEqual([{ teamId: 'team-3' }])
    const hello = socket().lastEmitted('phone:hello')?.[0] as { token: string } | undefined
    const practiceToken = hello?.token
    expect(localStorage.getItem('tell-a-hoe:phone-token:2')).toBe(practiceToken)
    expect(localStorage.getItem('tell-a-hoe:phone-token')).toBeNull()
  })

  it('does not auto-claim when the phone already has a team', async () => {
    window.history.replaceState(null, '', '/play?player=1&team=team-1')
    render(<PhoneApp />)
    socket().setAck('phone:hello', { teamId: 'team-2' })
    socket().fire('connect')
    expect(socket().count('phone:claim')).toBe(0)
  })
})

describe('phone token', () => {
  it('creates a 32-character hex token', () => {
    expect(createToken()).toMatch(/^[0-9a-f]{32}$/)
  })

  it('keeps separate tokens for separate practice players', () => {
    const store = new Map<string, string>()
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }
    expect(loadOrCreateToken(storage, '1')).not.toBe(loadOrCreateToken(storage, '2'))
    expect(loadOrCreateToken(storage, '1')).toBe(loadOrCreateToken(storage, '1'))
  })

  it('reuses a saved token and replaces a malformed one', () => {
    const store = new Map<string, string>()
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }
    const first = loadOrCreateToken(storage)
    expect(loadOrCreateToken(storage)).toBe(first)
    store.set([...store.keys()][0], 'nope')
    expect(loadOrCreateToken(storage)).not.toBe('nope')
  })

  it('still works when storage is blocked', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => undefined,
    }
    expect(loadOrCreateToken(blocked)).toMatch(/^[0-9a-f]{32}$/)
    expect(loadOrCreateToken(null)).toMatch(/^[0-9a-f]{32}$/)
  })
})

describe('Sled Run on the phone', () => {
  const sledQuestion = (overrides: Partial<PublicQuestion> = {}) =>
    question({
      id: 'sled#1',
      kind: 'sled',
      inputMode: 'text',
      prompt: 'Name a Christmas movie.',
      clues: ['Race 2 of 4, on Mont Blanc. Rarer answers send your sled further down.'],
      answerOrder: [],
      answering: null,
      sled: { run: 2, runs: 4, intro: false, mountain: 'Mont Blanc', points: { 'team-2': 185 }, finished: false },
      ...overrides,
    })

  it('tells teams the Sled Race is about to start while the host explains it', async () => {
    const intro = sledQuestion({
      prompt: 'Sled Race',
      inputMode: 'none',
      clues: [],
      sled: { run: 1, runs: 4, intro: true, mountain: 'the Matterhorn', points: {}, finished: false },
    })
    await joinAsReindeer(view({ question: intro }))
    expect(screen.getByText('Sled Race is about to start!')).toBeInTheDocument()
    expect(screen.queryByLabelText('Your answer')).not.toBeInTheDocument()
  })

  it('shows the team’s points so far and takes one answer per race', async () => {
    const user = await joinAsReindeer(view({ question: sledQuestion() }))
    expect(screen.getByText('Your Sled Race points:')).toHaveTextContent('Your Sled Race points: 185')
    await user.type(screen.getByLabelText('Your answer'), 'Krampus{Enter}')
    expect(socket().lastEmitted('phone:answer')).toEqual([{ questionId: 'sled#1', text: 'Krampus' }])

    socket().fire('view', view({ question: sledQuestion({ id: 'sled#2', prompt: 'Name a Christmas song.' }) }))
    expect(screen.getByLabelText('Your answer')).toHaveValue('')
  })

  it('keeps the result secret after time is up, until the host reveals it on the TV', async () => {
    await joinAsReindeer(view({ question: sledQuestion() }))
    socket().fire('view', view({ question: sledQuestion({ revealed: true, verdicts: {} }) }))
    expect(screen.getByText("Time's up! Watch the TV for your answer.")).toBeInTheDocument()
    expect(screen.queryByLabelText('Your answer')).not.toBeInTheDocument()

    socket().fire(
      'view',
      view({
        question: sledQuestion({
          revealed: true,
          verdicts: { 'team-2': { correct: true, points: 0, detail: 'Blue! 60 pts' } },
        }),
      }),
    )
    expect(screen.getByText('Blue! 60 pts')).toBeInTheDocument()
  })

  it('shows the run result and the final payout', async () => {
    await joinAsReindeer(
      view({
        question: sledQuestion({
          revealed: true,
          answer: 'Double black diamonds: Klaus, Krampus',
          verdicts: { 'team-2': { correct: true, points: 0, detail: 'Double Black! 100 pts' } },
        }),
      }),
    )
    expect(screen.getByText('Double Black! 100 pts')).toBeInTheDocument()

    socket().fire(
      'view',
      view({
        question: sledQuestion({
          id: 'sled#results',
          prompt: 'Final standings',
          revealed: true,
          sled: { run: 4, runs: 4, intro: false, mountain: 'Mont Blanc', points: { 'team-2': 185 }, finished: true },
          verdicts: { 'team-2': { correct: true, points: 100, detail: '185 race points' } },
        }),
      }),
    )
    expect(screen.getByText('+100! 185 race points')).toBeInTheDocument()
  })
})
