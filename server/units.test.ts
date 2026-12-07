// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { isLocalRequest, lanAddress } from './network.ts'
import { createRateLimiter } from './rateLimit.ts'
import { claimSlot, createSlots, releaseToken, teamForToken } from './slots.ts'

const TOKEN_A = 'a'.repeat(20)
const TOKEN_B = 'b'.repeat(20)

describe('slots', () => {
  const empty = createSlots(['team-1', 'team-2'])
  const online = (...tokens: string[]) => (t: string) => tokens.includes(t)

  it('lets a phone claim a free team', () => {
    const result = claimSlot(empty, 'team-1', TOKEN_A, online(TOKEN_A))
    expect(result.ok && teamForToken(result.slots, TOKEN_A)).toBe('team-1')
  })

  it('moves a phone that switches teams', () => {
    const first = claimSlot(empty, 'team-1', TOKEN_A, online(TOKEN_A))
    if (!first.ok) throw new Error('claim failed')
    const second = claimSlot(first.slots, 'team-2', TOKEN_A, online(TOKEN_A))
    expect(second.ok && second.slots).toEqual({ 'team-1': null, 'team-2': TOKEN_A })
  })

  it('refuses a team held by another online phone, but allows taking over an offline one', () => {
    const held = claimSlot(empty, 'team-1', TOKEN_A, online(TOKEN_A))
    if (!held.ok) throw new Error('claim failed')
    expect(claimSlot(held.slots, 'team-1', TOKEN_B, online(TOKEN_A, TOKEN_B))).toEqual({
      ok: false,
      reason: 'Another phone already has that team.',
    })
    const takeover = claimSlot(held.slots, 'team-1', TOKEN_B, online(TOKEN_B))
    expect(takeover.ok && teamForToken(takeover.slots, TOKEN_B)).toBe('team-1')
  })

  it('rejects unknown teams and releases tokens', () => {
    expect(claimSlot(empty, 'team-9', TOKEN_A, online()).ok).toBe(false)
    expect(releaseToken({ 'team-1': TOKEN_A, 'team-2': TOKEN_B }, TOKEN_A)).toEqual({ 'team-1': null, 'team-2': TOKEN_B })
    expect(teamForToken(empty, TOKEN_A)).toBeNull()
  })
})

describe('rate limiter', () => {
  it('allows bursts up to the limit within the window', () => {
    let now = 0
    const allow = createRateLimiter({ limit: 2, windowMs: 1000 }, () => now)
    expect([allow(), allow(), allow()]).toEqual([true, true, false])
    now = 1001
    expect(allow()).toBe(true)
  })
})

describe('network', () => {
  const iface = (address: string, internal = false) => ({
    address,
    internal,
    family: 'IPv4' as const,
    netmask: '',
    mac: '',
    cidr: null,
  })

  it('prefers a private Wi-Fi address', () => {
    expect(lanAddress({ lo0: [iface('127.0.0.1', true)], utun: [iface('100.64.0.2')], en0: [iface('192.168.1.20')] })).toBe(
      '192.168.1.20',
    )
  })

  it('falls back to any external address, then localhost', () => {
    expect(lanAddress({ utun: [iface('100.64.0.2')] })).toBe('100.64.0.2')
    expect(lanAddress({ lo0: [iface('127.0.0.1', true)], none: undefined })).toBe('localhost')
  })

  it.each([
    ['127.0.0.1', undefined, true],
    ['::1', 'http://localhost:5173', true],
    ['::ffff:127.0.0.1', 'http://127.0.0.1:3000', true],
    ['192.168.1.30', undefined, false],
    ['127.0.0.1', 'https://evil.example', false],
    ['127.0.0.1', 'not a url', false],
  ])('isLocalRequest(%s, %s) is %s', (address, origin, expected) => {
    expect(isLocalRequest(address, origin)).toBe(expected)
  })
})
