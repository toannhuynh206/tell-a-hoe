import { io, type Socket } from 'socket.io-client'
import { DEV_PARTY_PORT, type ClientToServerEvents, type ServerToClientEvents } from '../shared/protocol'

export type PartySocket = Socket<ServerToClientEvents, ClientToServerEvents>

const OPTIONS = { transports: ['websocket', 'polling'], reconnectionDelayMax: 3000 }

/**
 * In development Vite serves the page and the party server runs on its own port; in a build,
 * the party server serves the page itself, so the socket uses the same origin.
 */
export function partyServerUrl(location: Pick<Location, 'protocol' | 'hostname'>, isDev: boolean): string | null {
  return isDev ? `${location.protocol}//${location.hostname}:${DEV_PARTY_PORT}` : null
}

export function createPartySocket(): PartySocket {
  const url = partyServerUrl(window.location, import.meta.env.DEV)
  return url ? io(url, OPTIONS) : io(OPTIONS)
}
