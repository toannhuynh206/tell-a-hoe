import { act } from '@testing-library/react'

type Handler = (...args: unknown[]) => void

/**
 * Stand-in for a Socket.IO client in UI tests. Records what the page emits, answers acks
 * from a canned table, and lets tests fire server events.
 */
export class FakeSocket {
  readonly emitted: { event: string; args: unknown[] }[] = []
  private readonly handlers = new Map<string, Set<Handler>>()
  private readonly acks: Record<string, unknown>

  constructor(acks: Record<string, unknown> = {}) {
    this.acks = { ...acks }
  }

  on(event: string, handler: Handler): this {
    const set = this.handlers.get(event) ?? new Set<Handler>()
    set.add(handler)
    this.handlers.set(event, set)
    return this
  }

  emit(event: string, ...args: unknown[]): this {
    const ack = args.at(-1)
    const payload = typeof ack === 'function' ? args.slice(0, -1) : args
    this.emitted.push({ event, args: payload })
    if (typeof ack === 'function' && event in this.acks) {
      const reply = this.acks[event]
      ack(typeof reply === 'function' ? (reply as (...a: unknown[]) => unknown)(...payload) : reply)
    }
    return this
  }

  setAck(event: string, reply: unknown): void {
    this.acks[event] = reply
  }

  removeAllListeners(): this {
    this.handlers.clear()
    return this
  }

  disconnect(): this {
    return this
  }

  /** Simulates the server sending an event (wrapped in act so React updates). */
  fire(event: string, ...args: unknown[]): void {
    act(() => {
      this.handlers.get(event)?.forEach((handler) => handler(...args))
    })
  }

  lastEmitted(event: string): unknown[] | undefined {
    return this.emitted.filter((e) => e.event === event).at(-1)?.args
  }

  count(event: string): number {
    return this.emitted.filter((e) => e.event === event).length
  }
}
