import { networkInterfaces, type NetworkInterfaceInfo } from 'node:os'

type Interfaces = Readonly<Record<string, readonly NetworkInterfaceInfo[] | undefined>>

const PRIVATE_RANGES = [/^192\.168\./, /^10\./, /^172\.(1[6-9]|2\d|3[01])\./]

/** The laptop's address on the Wi-Fi, so phones know where to connect. Falls back to localhost. */
export function lanAddress(interfaces: Interfaces = networkInterfaces()): string {
  const candidates = Object.values(interfaces)
    .flatMap((list) => list ?? [])
    .filter((info) => info.family === 'IPv4' && !info.internal)
    .map((info) => info.address)
  return candidates.find((address) => PRIVATE_RANGES.some((range) => range.test(address))) ?? candidates[0] ?? 'localhost'
}

const LOOPBACK_ADDRESSES = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])
const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]'])

/**
 * Only the laptop itself may act as the host screen. Requires a loopback connection and, when the
 * browser sends an Origin, a local one, so a random web page can't take over the game.
 */
export function isLocalRequest(address: string, origin: string | undefined): boolean {
  if (!LOOPBACK_ADDRESSES.has(address)) return false
  if (!origin) return true
  try {
    return LOCAL_HOSTNAMES.has(new URL(origin).hostname)
  } catch {
    return false
  }
}
