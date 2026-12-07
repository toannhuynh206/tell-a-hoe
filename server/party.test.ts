// @vitest-environment node
import { createServer, type Server as HttpServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { Server } from 'socket.io'
import { io as connect, type Socket } from 'socket.io-client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ClientToServerEvents, PublicView, RemoteView, ServerToClientEvents } from '../src/shared/protocol.ts'
import { attachParty, type PartyServer } from './party.ts'

type Client = Socket<ServerToClientEvents, ClientToServerEvents>

const TEAM_IDS = ['team-1', 'team-2', 'team-3']
const JOIN_URL = 'http://192.168.1.20:3000/play'
const KEYS = ['a1'.repeat(16), 'b2'.repeat(16)]
const remoteUrlFor = (key: string) => `http://192.168.1.20:3000/remote?key=${key}`
const token = (c: string) => c.repeat(20)

const VIEW: PublicView = {
  phase: 'playing',
  teams: TEAM_IDS.map((id, i) => ({ id, name: `Team ${i + 1}`, score: 0 })),
  pickerId: 'team-1',
  question: null,
}

let http: HttpServer
let io: PartyServer
let url: string
let clients: Client[] = []

function startServer(options: { hostAllowed?: boolean; limit?: number } = {}) {
  http = createServer()
  io = new Server(http)
  const keys = [...KEYS]
  attachParty(io, {
    joinUrl: JOIN_URL,
    remoteUrlFor,
    createRemoteKey: () => keys.shift() ?? 'c3'.repeat(16),
    teamIds: TEAM_IDS,
    rateLimit: { limit: options.limit ?? 100, windowMs: 10_000 },
    isHost: () => options.hostAllowed ?? true,
  })
  return new Promise<void>((resolve) =>
    http.listen(0, () => {
      url = `http://localhost:${(http.address() as AddressInfo).port}`
      resolve()
    }),
  )
}

function client(): Promise<Client> {
  const socket: Client = connect(url, { transports: ['websocket'], forceNew: true })
  clients.push(socket)
  return new Promise((resolve) => socket.on('connect', () => resolve(socket)))
}

/** Resolves with the next payload of an event. */
const next = <E extends keyof ServerToClientEvents>(socket: Client, event: E) =>
  new Promise<Parameters<ServerToClientEvents[E]>[0]>((resolve) => {
    socket.once(event as 'view', ((payload: unknown) => resolve(payload as never)) as never)
  })

/** Resolves with the first `presence` update that matches. */
const presenceWhere = (socket: Client, match: (ids: string[]) => boolean) =>
  new Promise<string[]>((resolve) => {
    const onPresence = (ids: string[]) => {
      if (!match(ids)) return
      socket.off('presence', onPresence)
      resolve(ids)
    }
    socket.on('presence', onPresence)
  })

const presenceOf = (socket: Client, match: (n: number) => boolean) =>
  new Promise<number>((resolve) => {
    const onCount = (n: number) => {
      if (!match(n)) return
      socket.off('remote:presence', onCount)
      resolve(n)
    }
    socket.on('remote:presence', onCount)
  })

async function host() {
  const socket = await client()
  const ack = await socket.emitWithAck('host:hello')
  return { socket, ack }
}

async function phone(t: string, teamId?: string) {
  const socket = await client()
  const session = await socket.emitWithAck('phone:hello', { token: t })
  const claim = teamId ? await socket.emitWithAck('phone:claim', { teamId }) : null
  return { socket, session, claim }
}

beforeEach(() => {
  clients = []
})

afterEach(async () => {
  clients.forEach((c) => c.disconnect())
  await io.close()
})

describe('party server', () => {
  it('greets the host with the phone join link', async () => {
    await startServer()
    const { ack } = await host()
    expect(ack).toEqual({ ok: true, joinUrl: JOIN_URL, remoteUrl: remoteUrlFor(KEYS[0]) })
  })

  it('refuses host access to anyone but the laptop', async () => {
    await startServer({ hostAllowed: false })
    const { socket, ack } = await host()
    expect(ack.ok).toBe(false)
    // A refused host can't push views to phones.
    const p = await phone(token('a'))
    let received = false
    p.socket.on('view', () => (received = true))
    socket.emit('host:view', VIEW)
    await new Promise((r) => setTimeout(r, 50))
    expect(received).toBe(false)
  })

  it('lets phones claim teams, reports presence, and blocks double claims', async () => {
    await startServer()
    const h = await host()
    const presence = next(h.socket, 'presence')
    const a = await phone(token('a'), 'team-1')
    expect(a.claim).toEqual({ ok: true, teamId: 'team-1' })
    expect(await presence).toEqual([])

    const b = await phone(token('b'), 'team-1')
    expect(b.claim).toMatchObject({ ok: false })

    const rejoin = await phone(token('a'))
    expect(rejoin.session).toEqual({ teamId: 'team-1' })
  })

  it('relays the host view to phones, including late joiners', async () => {
    await startServer()
    const h = await host()
    const early = await phone(token('a'))
    const viewed = next(early.socket, 'view')
    h.socket.emit('host:view', VIEW)
    expect(await viewed).toEqual(VIEW)

    const late = await client()
    const lateView = next(late, 'view')
    await late.emitWithAck('phone:hello', { token: token('b') })
    expect(await lateView).toEqual(VIEW)
  })

  it('drops malformed host views', async () => {
    await startServer()
    const h = await host()
    const p = await phone(token('a'))
    let received = false
    p.socket.on('view', () => (received = true))
    h.socket.emit('host:view', { phase: 'party' } as unknown as PublicView)
    await new Promise((r) => setTimeout(r, 50))
    expect(received).toBe(false)
  })

  it('forwards renames and answers from the team that owns the phone', async () => {
    await startServer()
    const h = await host()
    const p = await phone(token('a'), 'team-2')

    const renamed = next(h.socket, 'team:rename')
    p.socket.emit('phone:rename', { name: '  Jingle Squad ' })
    expect(await renamed).toEqual({ teamId: 'team-2', name: 'Jingle Squad' })

    const answered = next(h.socket, 'team:answer')
    p.socket.emit('phone:answer', { questionId: 'rare-1', text: 'Blitzen' })
    expect(await answered).toEqual({ teamId: 'team-2', questionId: 'rare-1', text: 'Blitzen' })
  })

  it('ignores actions from phones without a team, and invalid payloads', async () => {
    await startServer()
    const h = await host()
    const loner = await phone(token('a'))
    const owner = await phone(token('b'), 'team-1')
    const events: string[] = []
    h.socket.onAny((event: string) => event.startsWith('team:') && events.push(event))

    loner.socket.emit('phone:answer', { questionId: 'q', text: 'no team' })
    owner.socket.emit('phone:answer', { questionId: 'q', text: 'x'.repeat(500) })
    owner.socket.emit('phone:rename', { name: '   ' })
    await new Promise((r) => setTimeout(r, 50))
    expect(events).toEqual([])
  })

  it('frees a team when its phone leaves it', async () => {
    await startServer()
    const p = await phone(token('a'), 'team-3')
    const session = next(p.socket, 'session')
    p.socket.emit('phone:release')
    expect(await session).toEqual({ teamId: null })
    const other = await phone(token('b'), 'team-3')
    expect(other.claim).toEqual({ ok: true, teamId: 'team-3' })
  })

  it('lets a new phone take over a team whose phone went offline', async () => {
    await startServer()
    const h = await host()
    const old = await phone(token('a'), 'team-1')
    await presenceWhere(h.socket, (ids) => ids.includes('team-1'))
    const presenceAfterLeave = presenceWhere(h.socket, (ids) => ids.length === 0)
    old.socket.disconnect()
    expect(await presenceAfterLeave).toEqual([])
    const replacement = await phone(token('b'), 'team-1')
    expect(replacement.claim).toEqual({ ok: true, teamId: 'team-1' })
  })

  it('rate limits chatty phones', async () => {
    await startServer({ limit: 3 })
    const p = await phone(token('a'), 'team-1')
    const notice = next(p.socket, 'notice')
    p.socket.emit('phone:answer', { questionId: 'q', text: 'a' })
    p.socket.emit('phone:answer', { questionId: 'q', text: 'b' })
    expect(await notice).toMatch(/slow down/i)
  })
})

describe('host remote', () => {
  const REMOTE_VIEW: RemoteView = {
    phase: 'playing',
    teams: VIEW.teams,
    pickerId: 'team-1',
    soundOn: true,
    tvSoundBlocked: false,
    bonus: [],
    canUndo: false,
    board: [],
    question: null,
  }

  async function remote(key: string) {
    const socket = await client()
    const ack = await socket.emitWithAck('remote:hello', { key })
    return { socket, ack }
  }

  it('lets in a remote with the right key, and tells the host it connected', async () => {
    await startServer()
    const h = await host()
    const connected = presenceOf(h.socket, (n) => n === 1)
    expect((await remote(KEYS[0])).ack).toEqual({ ok: true })
    expect(await connected).toBe(1)
    expect((await remote('f'.repeat(32))).ack).toEqual({ ok: false })
  })

  it('relays the host’s remote view, including to remotes that join later', async () => {
    await startServer()
    const h = await host()
    const early = await remote(KEYS[0])
    const viewed = next(early.socket, 'remote:view')
    h.socket.emit('host:remote-view', REMOTE_VIEW)
    expect(await viewed).toEqual(REMOTE_VIEW)

    const late = await client()
    const lateView = next(late, 'remote:view')
    await late.emitWithAck('remote:hello', { key: KEYS[0] })
    expect(await lateView).toEqual(REMOTE_VIEW)
  })

  it('never sends the remote view to team phones', async () => {
    await startServer()
    const h = await host()
    const p = await phone(token('a'), 'team-1')
    let leaked = false
    p.socket.on('remote:view', () => (leaked = true))
    h.socket.emit('host:remote-view', REMOTE_VIEW)
    await new Promise((r) => setTimeout(r, 50))
    expect(leaked).toBe(false)
  })

  it('forwards valid commands from the remote only', async () => {
    await startServer()
    const h = await host()
    const r = await remote(KEYS[0])
    const p = await phone(token('a'), 'team-1')
    const commands: unknown[] = []
    h.socket.on('remote:command', (c) => commands.push(c))

    p.socket.emit('remote:command', { type: 'reveal' })
    // Only the shape is checked here (the TV checks the rest); junk is dropped.
    r.socket.emit('remote:command', 'explode' as never)
    r.socket.emit('remote:command', { type: 'EXPLODE!!' } as never)
    const forwarded = next(h.socket, 'remote:command')
    r.socket.emit('remote:command', { type: 'award', teamId: 'team-2' })
    expect(await forwarded).toEqual({ type: 'award', teamId: 'team-2' })
    expect(commands).toEqual([{ type: 'award', teamId: 'team-2' }])
    // A newer command still gets through: the TV, not the server, checks the details.
    const gamble = next(h.socket, 'remote:command')
    r.socket.emit('remote:command', { type: 'bars-bonus-gamble', gamble: true })
    expect(await gamble).toEqual({ type: 'bars-bonus-gamble', gamble: true })
  })

  it('issues a new remote link on request and disconnects the old remote', async () => {
    await startServer()
    const h = await host()
    const old = await remote(KEYS[0])
    const dropped = new Promise<void>((resolve) => old.socket.on('disconnect', () => resolve()))
    const { remoteUrl } = await h.socket.emitWithAck('host:rotate-remote')
    expect(remoteUrl).toBe(remoteUrlFor(KEYS[1]))
    await dropped
    expect((await remote(KEYS[0])).ack).toEqual({ ok: false })
    expect((await remote(KEYS[1])).ack).toEqual({ ok: true })
  })

  it('refuses remote-view and rotation from non-hosts', async () => {
    await startServer({ hostAllowed: false })
    const r = await remote(KEYS[0])
    const intruder = await client()
    let received = false
    r.socket.on('remote:view', () => (received = true))
    intruder.emit('host:remote-view', REMOTE_VIEW)
    intruder.emit('host:rotate-remote', () => undefined)
    await new Promise((res) => setTimeout(res, 50))
    expect(received).toBe(false)
    expect((await remote(KEYS[0])).ack).toEqual({ ok: true })
  })
})

describe('one TV screen at a time', () => {
  it('lets the newest host take over and ignores the old one', async () => {
    await startServer()
    const oldTv = await host()
    const replaced = next(oldTv.socket, 'host:replaced')
    const newTv = await host()
    await replaced
    const p = await phone(token('a'), 'team-1')
    const views: PublicView[] = []
    p.socket.on('view', (v) => views.push(v))

    oldTv.socket.emit('host:view', { ...VIEW, pickerId: 'team-3' })
    newTv.socket.emit('host:view', VIEW)
    await new Promise((r) => setTimeout(r, 80))
    expect(views).toEqual([VIEW])

    // Only the current TV hears from phones, so nothing gets applied twice.
    const heard: string[] = []
    oldTv.socket.on('team:answer', () => heard.push('old'))
    newTv.socket.on('team:answer', () => heard.push('new'))
    p.socket.emit('phone:answer', { questionId: 'q', text: 'x' })
    await new Promise((r) => setTimeout(r, 80))
    expect(heard).toEqual(['new'])
  })
})

describe('Daily Tens privacy', () => {
  it("sends each phone its own team's answers and only the progress of the others", async () => {
    const { viewForPhone } = await import('./party.ts')
    const team = (texts: string[]) => ({ found: texts.map((text, i) => ({ rank: i + 1, text })), livesLeft: 3, finished: false, out: false })
    const base = {
      ...VIEW,
      question: {
        id: 'q', kind: 'tens' as const, category: 'c', value: 200, prompt: 'p', clues: [], unit: null,
        inputMode: 'text' as const, revealed: false, answer: null, answerOrder: [], answering: null,
        missed: [], submitted: [], verdicts: null, explanation: [], sled: null, crack: null,
        tens: {
          started: true, size: 10, lives: 3, wordBank: null, over: false, winners: [], list: null,
          teams: { 'team-1': team(['Margarita']), 'team-2': team(['Mojito', 'Mimosa']) },
        },
      },
    }
    const forTeam1 = viewForPhone(base, 'team-1').question?.tens?.teams
    expect(forTeam1?.['team-1'].found).toEqual([{ rank: 1, text: 'Margarita' }])
    expect(forTeam1?.['team-2'].found).toEqual([{ rank: 1, text: '' }, { rank: 2, text: '' }])
    const over = { ...base, question: { ...base.question, tens: { ...base.question.tens, over: true } } }
    expect(viewForPhone(over, 'team-1')).toBe(over)
  })
})
