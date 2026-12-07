import { useCallback, useEffect, useRef, useState } from 'react'
import { createPartySocket, type PartySocket } from '../party/client'
import type { PublicView } from '../shared/protocol'
import { loadOrCreateToken } from './token'

export type PhoneStatus = 'connecting' | 'online' | 'offline'

/** What this phone has sent for each question, so it can show "Locked in: …". */
export interface Sent {
  readonly answer?: string
}

export interface PhoneParty {
  readonly status: PhoneStatus
  readonly teamId: string | null
  readonly view: PublicView | null
  readonly problem: string | null
  readonly sent: Readonly<Record<string, Sent>>
  readonly claim: (teamId: string) => void
  readonly leave: () => void
  readonly rename: (name: string) => void
  readonly answer: (questionId: string, text: string) => void
}

const NOTICE_MS = 4000

const vibrate = (ms: number) => {
  if (typeof navigator.vibrate === 'function') navigator.vibrate(ms)
}

/** Practice links like `/play?player=2&team=team-2` let one laptop play as several phones. */
function practiceParams(search: string): { player?: string; team?: string } {
  const params = new URLSearchParams(search)
  const player = params.get('player') ?? ''
  const team = params.get('team') ?? ''
  return {
    player: /^\d{1,2}$/.test(player) ? player : undefined,
    team: /^team-\d{1,2}$/.test(team) ? team : undefined,
  }
}

export function usePhoneParty(): PhoneParty {
  const [practice] = useState(() => practiceParams(window.location.search))
  const [token] = useState(() => loadOrCreateToken(undefined, practice.player))
  const [status, setStatus] = useState<PhoneStatus>('connecting')
  const [teamId, setTeamId] = useState<string | null>(null)
  const [view, setView] = useState<PublicView | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [sent, setSent] = useState<Readonly<Record<string, Sent>>>({})
  const socketRef = useRef<PartySocket | null>(null)

  useEffect(() => {
    const socket = createPartySocket()
    socketRef.current = socket
    socket.on('connect', () => {
      setStatus('online')
      socket.emit('phone:hello', { token }, (res) => {
        setTeamId(res.teamId)
        // A practice phone joins its team straight away.
        if (!res.teamId && practice.team) {
          socket.emit('phone:claim', { teamId: practice.team }, (claim) => {
            if (claim.ok) setTeamId(claim.teamId)
          })
        }
      })
    })
    socket.on('disconnect', () => setStatus('offline'))
    socket.on('connect_error', () => setStatus('offline'))
    socket.on('view', setView)
    socket.on('session', (res) => setTeamId(res.teamId))
    socket.on('notice', setProblem)
    return () => {
      socket.removeAllListeners()
      socket.disconnect()
      socketRef.current = null
    }
  }, [token, practice.team])

  useEffect(() => {
    if (!problem) return undefined
    const timer = window.setTimeout(() => setProblem(null), NOTICE_MS)
    return () => window.clearTimeout(timer)
  }, [problem])

  const remember = (questionId: string, update: Sent) =>
    setSent((prev) => ({ ...prev, [questionId]: { ...prev[questionId], ...update } }))

  const claim = useCallback((id: string) => {
    socketRef.current?.emit('phone:claim', { teamId: id }, (res) => {
      if (res.ok) {
        setTeamId(res.teamId)
        setProblem(null)
      } else {
        setProblem(res.reason)
      }
    })
  }, [])

  return {
    status,
    teamId,
    view,
    problem,
    sent,
    claim,
    leave: () => socketRef.current?.emit('phone:release'),
    rename: (name) => socketRef.current?.emit('phone:rename', { name }),
    answer: (questionId, text) => {
      socketRef.current?.emit('phone:answer', { questionId, text })
      remember(questionId, { answer: text })
      vibrate(40)
    },
  }
}
