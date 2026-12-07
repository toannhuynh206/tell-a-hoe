/** Which phone (identified by a random token it keeps in local storage) controls each team. */
export type Slots = Readonly<Record<string, string | null>>

export type ClaimResult = { ok: true; slots: Slots } | { ok: false; reason: string }

export const createSlots = (teamIds: readonly string[]): Slots => Object.fromEntries(teamIds.map((id) => [id, null]))

export function teamForToken(slots: Slots, token: string): string | null {
  return Object.entries(slots).find(([, owner]) => owner === token)?.[0] ?? null
}

export function releaseToken(slots: Slots, token: string): Slots {
  return Object.fromEntries(Object.entries(slots).map(([id, owner]) => [id, owner === token ? null : owner]))
}

/**
 * Gives a team to a phone. A team held by a phone that's gone offline can be taken over,
 * so a dead battery doesn't lock a team out for the night.
 */
export function claimSlot(
  slots: Slots,
  teamId: string,
  token: string,
  isOnline: (token: string) => boolean,
): ClaimResult {
  if (!(teamId in slots)) return { ok: false, reason: 'That team does not exist.' }
  const owner = slots[teamId]
  if (owner !== null && owner !== token && isOnline(owner)) {
    return { ok: false, reason: 'Another phone already has that team.' }
  }
  return { ok: true, slots: { ...releaseToken(slots, token), [teamId]: token } }
}
