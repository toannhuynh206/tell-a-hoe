/** Loads YouTube's IFrame Player API (https://developers.google.com/youtube/iframe_api_reference). */

export interface YTPlayer {
  playVideo(): void
  pauseVideo(): void
  mute(): void
  unMute(): void
  /** 0 to 100. */
  setVolume(volume: number): void
  destroy(): void
}

interface YTEvent {
  readonly data: number
}

export interface YTNamespace {
  Player: new (
    element: HTMLElement,
    options: {
      videoId: string
      playerVars: Record<string, string | number>
      events: { onReady: () => void; onStateChange: (e: YTEvent) => void; onError: (e: YTEvent) => void }
    },
  ) => YTPlayer
}

declare global {
  interface Window {
    YT?: YTNamespace
    onYouTubeIframeAPIReady?: () => void
  }
}

const API_URL = 'https://www.youtube.com/iframe_api'
/** YouTube's playing state. */
export const PLAYING = 1
let apiLoading: Promise<YTNamespace> | null = null

/** Loads YouTube's player script once, however many videos use it. */
export function loadYouTubeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  if (!apiLoading) {
    apiLoading = new Promise((resolve, reject) => {
      const previous = window.onYouTubeIframeAPIReady
      window.onYouTubeIframeAPIReady = () => {
        previous?.()
        if (window.YT) resolve(window.YT)
      }
      const script = document.createElement('script')
      script.src = API_URL
      script.async = true
      script.onerror = () => {
        apiLoading = null
        reject(new Error('YouTube could not load'))
      }
      document.head.appendChild(script)
    })
  }
  return apiLoading
}

