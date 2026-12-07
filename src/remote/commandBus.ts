import { createContext, useContext, useEffect, useRef } from 'react'
import type { RemoteCommand, RemoteCommandType } from '../shared/protocol'

export type CommandHandlers = {
  readonly [T in RemoteCommandType]?: (command: Extract<RemoteCommand, { type: T }>) => void
}

export interface CommandBus {
  /** Registers a set of handlers; returns a function that removes them. */
  readonly subscribe: (getHandlers: () => CommandHandlers) => () => void
  /** Runs a command on the most recently mounted screen that handles it. Returns whether one did. */
  readonly dispatch: (command: RemoteCommand) => boolean
}

/**
 * Routes host-remote commands to whatever is on screen: the open question handles "reveal",
 * the board handles "open", and so on. The innermost (latest) screen gets first say.
 */
export function createCommandBus(): CommandBus {
  let subscribers: readonly (() => CommandHandlers)[] = []
  return {
    subscribe(getHandlers) {
      subscribers = [...subscribers, getHandlers]
      return () => {
        subscribers = subscribers.filter((s) => s !== getHandlers)
      }
    },
    dispatch(command) {
      const handler = [...subscribers]
        .reverse()
        .map((get) => get()[command.type])
        .find((h) => h !== undefined) as ((c: RemoteCommand) => void) | undefined
      handler?.(command)
      return handler !== undefined
    },
  }
}

export const RemoteBusContext = createContext<CommandBus | null>(null)

/** Lets a screen respond to host-remote commands while it's mounted. Always uses the latest handlers. */
export function useRemoteCommands(handlers: CommandHandlers, busOverride?: CommandBus): void {
  const contextBus = useContext(RemoteBusContext)
  const bus = busOverride ?? contextBus
  const latest = useRef(handlers)

  useEffect(() => {
    latest.current = handlers
  })

  useEffect(() => bus?.subscribe(() => latest.current), [bus])
}

export interface TimerStatus {
  readonly running: boolean
  readonly remaining: number
}

/** Question screens report their countdown here so the remote can show it. */
export const TimerReportContext = createContext<(status: TimerStatus | null) => void>(() => undefined)

export function useReportTimer(status: TimerStatus): void {
  const report = useContext(TimerReportContext)
  const { running, remaining } = status

  useEffect(() => {
    report({ running, remaining })
  }, [report, running, remaining])

  useEffect(() => () => report(null), [report])
}

export interface VideoStatus {
  readonly ready: boolean
  readonly playing: boolean
  readonly muted: boolean
  /** 0 to 100. */
  readonly volume: number
  readonly error: string | null
}

/** The TV's YouTube player reports here so the remote's Play / Mute / Pause buttons stay in step. */
export const VideoReportContext = createContext<(status: VideoStatus | null) => void>(() => undefined)
