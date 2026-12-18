// Which app's colours the room is showing, and where its light falls.
// Cards set it on hover and focus; AmbientField draws it.
import { useSyncExternalStore } from 'react'

export interface Ambient {
  palette: [string, string, string]
  /** Where the card's light pools: the middle of its bottom edge, in viewport pixels. */
  spot: { x: number; y: number }
}

/** How long the room holds a colour after the pointer leaves a card, so
    moving between cards blends from one to the next instead of flashing back. */
const LINGER_MS = 220

let current: Ambient | null = null
let clearTimer: number | undefined
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function lightRoom(palette: Ambient['palette'], card: Element) {
  window.clearTimeout(clearTimer)
  const r = card.getBoundingClientRect()
  current = { palette, spot: { x: r.left + r.width / 2, y: r.bottom } }
  emit()
}

export function dimRoom() {
  window.clearTimeout(clearTimer)
  clearTimer = window.setTimeout(() => {
    current = null
    emit()
  }, LINGER_MS)
}

export function useAmbient() {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => current,
  )
}
