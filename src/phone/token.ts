const TOKEN_KEY = 'tell-a-hoe:phone-token'
const TOKEN_BYTES = 16

/**
 * A random id this phone keeps so it gets its team back after a refresh or reconnect.
 * Uses getRandomValues because randomUUID needs HTTPS, and phones connect over plain http on the LAN.
 */
export function createToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(TOKEN_BYTES))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** `slot` gives practice phones on one laptop (`/play?player=2`) their own separate identities. */
export function loadOrCreateToken(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = safeStorage(),
  slot?: string,
): string {
  const key = slot ? `${TOKEN_KEY}:${slot}` : TOKEN_KEY
  try {
    const saved = storage?.getItem(key)
    if (saved && /^[0-9a-f]{32}$/.test(saved)) return saved
    const fresh = createToken()
    storage?.setItem(key, fresh)
    return fresh
  } catch {
    // Private browsing can block storage; the phone just won't remember its team after a refresh.
    return createToken()
  }
}

function safeStorage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}
