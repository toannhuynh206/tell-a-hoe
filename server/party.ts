import { randomBytes } from 'node:crypto'
import type { Server, Socket } from 'socket.io'
import type { z } from 'zod'
import {
  type RemoteCommand,
  answerSchema,
  claimSchema,
  phoneHelloSchema,
  publicViewSchema,
  remoteHelloSchema,
  remoteViewSchema,
  renameSchema,
  type ClientToServerEvents,
  type PublicView,
  type RemoteView,
  type ServerToClientEvents,
} from '../src/shared/protocol.ts'
import { isLocalRequest } from './network.ts'
import { createRateLimiter, type RateLimit } from './rateLimit.ts'
import { claimSlot, createSlots, releaseToken, teamForToken, type Slots } from './slots.ts'

interface SocketData {
  role?: 'host' | 'phone' | 'remote'
  token?: string
}

export type PartyServer = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>
type PartySocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>

export interface PartyOptions {
  readonly joinUrl: string
  /** The host remote's link for a given secret key. */
  readonly remoteUrlFor: (key: string) => string
  /** Makes a new secret remote key; random by default. */
  readonly createRemoteKey?: () => string
  readonly teamIds: readonly string[]
  readonly rateLimit?: RateLimit
  readonly isHost?: (socket: PartySocket) => boolean
}

const HOSTS = 'hosts'
const PHONES = 'phones'
const REMOTES = 'remotes'
const REMOTE_KEY_BYTES = 16

const randomRemoteKey = () => randomBytes(REMOTE_KEY_BYTES).toString('hex')
const DEFAULT_RATE_LIMIT: RateLimit = { limit: 30, windowMs: 5000 }

const defaultIsHost = (socket: PartySocket) => isLocalRequest(socket.handshake.address, socket.handshake.headers.origin)

function parse<T>(schema: z.ZodType<T>, payload: unknown): T | null {
  const result = schema.safeParse(payload)
  return result.success ? result.data : null
}

const isAck = (value: unknown): value is (...args: never[]) => void => typeof value === 'function'

const MAX_COMMAND_BYTES = 2_000

/**
 * The remote's commands are checked in full by the TV, which always runs the latest build. The
 * server only checks the shape, so a server left running across a rebuild never drops new commands.
 */
export function looksLikeCommand(payload: unknown): payload is RemoteCommand {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) return false
  const { type } = payload as { type?: unknown }
  if (typeof type !== 'string' || !/^[a-z-]{1,40}$/.test(type)) return false
  try {
    return JSON.stringify(payload).length <= MAX_COMMAND_BYTES
  } catch {
    return false
  }
}

/** Daily Tens: a phone sees its own team's answers, and only the progress (not the answers) of others. */
export function viewForPhone(view: PublicView, teamId: string | null): PublicView {
  const tens = view.question?.tens
  if (!view.question || !tens || tens.over) return view
  const teams = Object.fromEntries(
    Object.entries(tens.teams).map(([id, t]) => [id, id === teamId ? t : { ...t, found: t.found.map((f) => ({ ...f, text: '' })) }]),
  )
  return { ...view, question: { ...view.question, tens: { ...tens, teams } } }
}

/** Relays between the host screen (the source of truth) and team phones. Phones send names and typed answers. */
export function attachParty(io: PartyServer, options: PartyOptions): void {
  let slots: Slots = createSlots(options.teamIds)
  let latestView: PublicView | null = null
  let latestRemoteView: RemoteView | null = null
  const createRemoteKey = options.createRemoteKey ?? randomRemoteKey
  // Only someone who scanned the host-remote QR (shown on the laptop) knows this.
  let remoteKey = createRemoteKey()
  const isHost = options.isHost ?? defaultIsHost

  const remoteSockets = () => [...io.of('/').sockets.values()].filter((s) => s.data.role === 'remote')
  const sendRemotePresence = () => io.to(HOSTS).emit('remote:presence', remoteSockets().length)

  const onlineTokens = () =>
    new Set([...io.of('/').sockets.values()].flatMap((s) => (s.data.role === 'phone' && s.data.token ? [s.data.token] : [])))

  const presence = () => {
    const online = onlineTokens()
    return options.teamIds.filter((id) => {
      const owner = slots[id]
      return owner !== null && online.has(owner)
    })
  }

  const sendPresence = () => io.to(HOSTS).emit('presence', presence())

  const teamOf = (socket: PartySocket) => (socket.data.token ? teamForToken(slots, socket.data.token) : null)

  io.on('connection', (socket) => {
    const allow = createRateLimiter(options.rateLimit ?? DEFAULT_RATE_LIMIT)

    /** Wraps a handler with rate limiting so one phone can't flood the host. */
    const limited =
      <A extends unknown[]>(handler: (...args: A) => void) =>
      (...args: A) => {
        if (allow()) handler(...args)
        else socket.emit('notice', 'Slow down a little!')
      }

    socket.on('host:hello', (ack) => {
      if (!isAck(ack)) return
      if (!isHost(socket)) {
        ack({ ok: false, reason: 'Open the host screen on the laptop running the game (http://localhost).' })
        return
      }
      // Only one TV runs the game: the newest one takes over, so a leftover tab can't
      // show phones an old question or apply remote commands a second time.
      for (const other of io.of('/').sockets.values()) {
        if (other.id !== socket.id && other.data.role === 'host') {
          other.data.role = undefined
          void other.leave(HOSTS)
          other.emit('host:replaced')
        }
      }
      socket.data.role = 'host'
      void socket.join(HOSTS)
      ack({ ok: true, joinUrl: options.joinUrl, remoteUrl: options.remoteUrlFor(remoteKey) })
      socket.emit('presence', presence())
      socket.emit('remote:presence', remoteSockets().length)
    })

    socket.on('host:remote-view', (payload) => {
      if (socket.data.role !== 'host') return
      const view = parse(remoteViewSchema, payload)
      if (!view) return
      latestRemoteView = view
      io.to(REMOTES).emit('remote:view', view)
    })

    socket.on('host:rotate-remote', (ack) => {
      if (socket.data.role !== 'host' || !isAck(ack)) return
      remoteKey = createRemoteKey()
      remoteSockets().forEach((s) => s.disconnect(true))
      ack({ remoteUrl: options.remoteUrlFor(remoteKey) })
      sendRemotePresence()
    })

    socket.on(
      'remote:hello',
      limited((payload, ack) => {
        const hello = parse(remoteHelloSchema, payload)
        if (!isAck(ack)) return
        if (!hello || hello.key !== remoteKey) {
          ack({ ok: false })
          return
        }
        socket.data.role = 'remote'
        void socket.join(REMOTES)
        ack({ ok: true })
        if (latestRemoteView) socket.emit('remote:view', latestRemoteView)
        sendRemotePresence()
      }),
    )

    socket.on(
      'remote:command',
      limited((payload) => {
        if (socket.data.role !== 'remote') return
        if (looksLikeCommand(payload)) io.to(HOSTS).emit('remote:command', payload)
      }),
    )

    socket.on('host:view', (payload) => {
      if (socket.data.role !== 'host') return
      const view = parse(publicViewSchema, payload)
      if (!view) return
      latestView = view
      for (const phone of io.of('/').sockets.values()) {
        if (phone.data.role === 'phone') phone.emit('view', viewForPhone(view, teamOf(phone)))
      }
    })

    socket.on(
      'phone:hello',
      limited((payload, ack) => {
        const hello = parse(phoneHelloSchema, payload)
        if (!hello || !isAck(ack)) return
        socket.data.role = 'phone'
        socket.data.token = hello.token
        void socket.join(PHONES)
        ack({ teamId: teamForToken(slots, hello.token) })
        if (latestView) socket.emit('view', viewForPhone(latestView, teamForToken(slots, hello.token)))
        sendPresence()
      }),
    )

    socket.on(
      'phone:claim',
      limited((payload, ack) => {
        const claim = parse(claimSchema, payload)
        const token = socket.data.token
        if (!claim || !token || !isAck(ack)) return
        const online = onlineTokens()
        const result = claimSlot(slots, claim.teamId, token, (t) => online.has(t))
        if (!result.ok) {
          ack(result)
          return
        }
        slots = result.slots
        ack({ ok: true, teamId: claim.teamId })
        sendPresence()
      }),
    )

    socket.on(
      'phone:release',
      limited(() => {
        if (!socket.data.token) return
        slots = releaseToken(slots, socket.data.token)
        socket.emit('session', { teamId: null })
        sendPresence()
      }),
    )

    socket.on(
      'phone:rename',
      limited((payload) => {
        const rename = parse(renameSchema, payload)
        const teamId = teamOf(socket)
        if (rename && teamId) io.to(HOSTS).emit('team:rename', { teamId, name: rename.name })
      }),
    )

    socket.on(
      'phone:answer',
      limited((payload) => {
        const answer = parse(answerSchema, payload)
        const teamId = teamOf(socket)
        if (answer && teamId) io.to(HOSTS).emit('team:answer', { teamId, ...answer })
      }),
    )

    socket.on('disconnect', () => {
      sendPresence()
      if (socket.data.role === 'remote') sendRemotePresence()
    })
  })
}
