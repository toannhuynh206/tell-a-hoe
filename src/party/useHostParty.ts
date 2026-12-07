import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { playLockIn } from '../audio/sounds'
import type { GameAction } from '../game/reducer'
import { findQuestion, liveQuestionId } from '../game/selectors'
import { crackAnswerSubject, parseLadderTry } from '../game/crack'
import type { CrackQuestion } from '../game/types'
import type { CommandBus } from '../remote/commandBus'
import { remoteCommandSchema, type RemoteView } from '../shared/protocol'
import type { Board, GameState } from '../game/types'
import { createPartySocket, type PartySocket } from './client'
import { emptyRound, liveRoundReducer, roundFor, type LiveRound } from './liveRound'
import { buildPublicView } from './publicView'

/** `replaced`: another TV screen took over the game, so this one stays quiet. */
export type PartyStatus = 'connecting' | 'online' | 'offline' | 'denied' | 'replaced'

export interface HostParty {
  readonly status: PartyStatus
  readonly problem: string | null
  readonly joinUrl: string | null
  /** Secret link for the host's own phone to run the game. */
  readonly remoteUrl: string | null
  readonly remoteCount: number
  readonly publishRemote: (view: RemoteView) => void
  readonly rotateRemote: () => void
  /** Make this screen the game screen again after another one took over. */
  readonly takeOver: () => void
  readonly connectedTeamIds: readonly string[]
  /** The live round for the open question or Sled Run run (empty when none is open). */
  readonly round: LiveRound
  readonly reveal: () => void
  readonly markMissed: (teamId: string) => void
  readonly setSubmission: (teamId: string, text: string) => void
}

/** Connects the host screen to the party server: relays phone input in, and the public view out. */
export function useHostParty(
  state: GameState,
  board: Board,
  dispatch: (action: GameAction) => void,
  bus: CommandBus,
): HostParty {
  const [storedRound, dispatchRound] = useReducer(liveRoundReducer, emptyRound(null))
  const [status, setStatus] = useState<PartyStatus>('connecting')
  const [problem, setProblem] = useState<string | null>(null)
  const [joinUrl, setJoinUrl] = useState<string | null>(null)
  const [remoteUrl, setRemoteUrl] = useState<string | null>(null)
  const [remoteCount, setRemoteCount] = useState(0)
  const [connectedTeamIds, setConnected] = useState<readonly string[]>([])
  const socketRef = useRef<PartySocket | null>(null)
  const replacedRef = useRef(false)
  const helloRef = useRef<() => void>(() => undefined)
  // Phone input must carry this id; Sled Runs get a fresh one per run.
  const liveId = liveQuestionId(state, board)
  const liveRef = useRef(liveId)
  // Daily Tens guesses go straight into the game (each one counts), not into the live round.
  const active = findQuestion(board, state.activeQuestionId)?.question
  const tensId = active?.kind === 'tens' ? active.id : null
  const tensRef = useRef(tensId)
  // Trivia Crack answers come in one per subject ("trivia-100:math") and are saved with the game.
  const crack = active?.kind === 'crack' ? active : null
  const crackRef = useRef<CrackQuestion | null>(crack)

  useEffect(() => {
    liveRef.current = liveId
    tensRef.current = tensId
    crackRef.current = crack
  }, [liveId, tensId, crack])

  useEffect(() => {
    const socket = createPartySocket()
    socketRef.current = socket

    const hello = () =>
      socket.emit('host:hello', (res) => {
        if (res.ok) {
          setStatus('online')
          setProblem(null)
          setJoinUrl(res.joinUrl)
          setRemoteUrl(res.remoteUrl)
        } else {
          setStatus('denied')
          setProblem(res.reason)
        }
      })
    socket.on('connect', () => {
      // A screen that was replaced stays quiet when it reconnects, so it can't steal the game back.
      if (!replacedRef.current) hello()
    })
    socket.on('host:replaced', () => {
      replacedRef.current = true
      setStatus('replaced')
    })
    helloRef.current = () => {
      replacedRef.current = false
      hello()
    }
    socket.on('disconnect', () => setStatus((s) => (s === 'replaced' ? s : 'offline')))
    socket.on('connect_error', () => {
      setStatus('offline')
      setProblem('The party server is not running, so phones cannot join. Start the game with "npm run party".')
    })
    socket.on('presence', (ids) => setConnected(ids))
    socket.on('remote:presence', setRemoteCount)
    // The TV checks every remote command against its own (always current) list.
    socket.on('remote:command', (payload) => {
      const command = remoteCommandSchema.safeParse(payload)
      if (command.success) bus.dispatch(command.data)
      else console.warn('Ignored an unknown remote command', payload)
    })
    socket.on('team:rename', ({ teamId, name }) => dispatch({ type: 'RENAME_TEAM', teamId, name }))
    socket.on('team:answer', ({ teamId, questionId, text }) => {
      if (questionId === tensRef.current) {
        dispatch({ type: 'TENS_GUESS', questionId, teamId, text })
        return
      }
      const crackQuestion = crackRef.current
      const ladderTry = crackQuestion ? parseLadderTry(crackQuestion, questionId, text) : null
      if (crackQuestion && ladderTry) {
        dispatch({ type: 'CRACK_LADDER_TRY', questionId: crackQuestion.id, teamId, ...ladderTry })
        return
      }
      const subject = crackQuestion ? crackAnswerSubject(crackQuestion, questionId) : null
      if (crackQuestion && subject) {
        dispatch({ type: 'CRACK_ANSWER', questionId: crackQuestion.id, teamId, subject, text })
        return
      }
      if (questionId !== liveRef.current) return
      dispatchRound({ type: 'PHONE_SUBMIT', questionId, teamId, text })
      playLockIn()
    })

    return () => {
      socket.removeAllListeners()
      socket.disconnect()
      socketRef.current = null
    }
  }, [dispatch, bus])

  const round = useMemo(() => roundFor(storedRound, liveId), [storedRound, liveId])
  const view = useMemo(() => buildPublicView(state, board, round), [state, board, round])

  useEffect(() => {
    if (status === 'online') socketRef.current?.emit('host:view', view)
  }, [view, status])

  const publishRemote = useCallback(
    (remoteView: RemoteView) => {
      if (status === 'online') socketRef.current?.emit('host:remote-view', remoteView)
    },
    [status],
  )

  const withActive = useCallback(
    (run: (questionId: string) => void) => {
      if (liveId !== null) run(liveId)
    },
    [liveId],
  )

  return {
    status,
    problem,
    joinUrl,
    remoteUrl,
    remoteCount,
    publishRemote,
    rotateRemote: () => socketRef.current?.emit('host:rotate-remote', (res) => setRemoteUrl(res.remoteUrl)),
    takeOver: () => helloRef.current(),
    connectedTeamIds,
    round,
    reveal: () => withActive((questionId) => dispatchRound({ type: 'REVEAL', questionId })),
    markMissed: (teamId) => withActive((questionId) => dispatchRound({ type: 'MISS', questionId, teamId })),
    setSubmission: (teamId, text) => withActive((questionId) => dispatchRound({ type: 'HOST_SET', questionId, teamId, text })),
  }
}
