import { useCallback, useEffect, useRef, useState } from 'react'
import { createPartySocket, type PartySocket } from '../party/client'
import { remoteKeySchema, type RemoteCommand, type RemoteView } from '../shared/protocol'

export type RemoteStatus = 'connecting' | 'online' | 'denied' | 'offline' | 'no-key'

export interface RemoteParty {
  readonly status: RemoteStatus
  readonly view: RemoteView | null
  readonly send: (command: RemoteCommand) => void
}

const keyFromUrl = (search: string): string | null => {
  const key = new URLSearchParams(search).get('key')
  return key && remoteKeySchema.safeParse(key).success ? key : null
}

/** Connects the host's phone to the game using the secret key from the remote link. */
export function useRemoteParty(): RemoteParty {
  const [key] = useState(() => keyFromUrl(window.location.search))
  const [status, setStatus] = useState<Exclude<RemoteStatus, 'no-key'>>('connecting')
  const [view, setView] = useState<RemoteView | null>(null)
  const socketRef = useRef<PartySocket | null>(null)

  useEffect(() => {
    if (!key) return undefined
    const socket = createPartySocket()
    socketRef.current = socket
    socket.on('connect', () => {
      socket.emit('remote:hello', { key }, (res) => setStatus(res.ok ? 'online' : 'denied'))
    })
    // A rotated link disconnects old remotes; they show as denied when they try again.
    socket.on('disconnect', () => setStatus((s) => (s === 'denied' ? s : 'offline')))
    socket.on('connect_error', () => setStatus('offline'))
    socket.on('remote:view', setView)
    return () => {
      socket.removeAllListeners()
      socket.disconnect()
      socketRef.current = null
    }
  }, [key])

  const send = useCallback((command: RemoteCommand) => {
    socketRef.current?.emit('remote:command', command)
  }, [])

  return { status: key ? status : 'no-key', view, send }
}
