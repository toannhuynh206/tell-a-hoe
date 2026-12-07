/** Pulls the video id and start time (seconds) out of any normal YouTube link. */
export interface YouTubeVideo {
  readonly id: string
  readonly start: number
}

const ID = /^[A-Za-z0-9_-]{11}$/

/** "1m30s", "90s", "90" -> 90 */
function parseTime(raw: string | null): number {
  if (!raw) return 0
  if (/^\d+$/.test(raw)) return Number(raw)
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(raw)
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0
}

export function parseYouTube(link: string): YouTubeVideo | null {
  let url: URL
  try {
    url = new URL(link.trim())
  } catch {
    return ID.test(link.trim()) ? { id: link.trim(), start: 0 } : null
  }
  const host = url.hostname.replace(/^www\.|^m\./, '')
  const start = parseTime(url.searchParams.get('t') ?? url.searchParams.get('start'))
  let id: string | null = null
  if (host === 'youtu.be') id = url.pathname.slice(1)
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = url.searchParams.get('v') ?? /^\/(?:embed|shorts|live)\/([^/?]+)/.exec(url.pathname)?.[1] ?? null
  }
  return id && ID.test(id) ? { id, start } : null
}
