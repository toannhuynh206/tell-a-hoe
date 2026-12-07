import { useEffect, useRef } from 'react'

const ACTIVATION_KEYS = new Set([' ', 'Enter'])

type HotkeyMap = Readonly<Record<string, () => void>>

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

/** Binds keys (by `KeyboardEvent.key`) while mounted. Ignored while typing in a field, except Escape. */
export function useHotkeys(map: HotkeyMap): void {
  const latest = useRef(map)

  useEffect(() => {
    latest.current = map
  }, [map])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key !== 'Escape' && isTyping(event.target)) return
      // Let Space/Enter press a focused button normally.
      if (ACTIVATION_KEYS.has(event.key) && event.target instanceof HTMLButtonElement) return
      const handler = latest.current[event.key]
      if (!handler) return
      event.preventDefault()
      handler()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
