// Which app's colours the room is showing, and where its light falls.
// Cards set it on hover and focus; AmbientField draws it.
import { useSyncExternalStore } from 'react'

/** An app's own effect in the room, drawn on top of its colours. */
export type RoomEffect = 'hexShield' | 'ink'

export interface Ambient {
  palette: [string, string, string]
  effect?: RoomEffect
  /** Where the card's light pools: the middle of its bottom edge, in viewport pixels. */
  spot: { x: number; y: number }
  /** The card itself, in viewport pixels. */
  card: { x: number; y: number; hw: number; hh: number }
}

/** How long the room holds a colour after the pointer leaves a card, so
    moving between cards blends from one to the next instead of flashing back. */
const LINGER_MS = 220

let current: Ambient | null = null
let clearTimer: number | undefined
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function cardBox(card: Element): Ambient['card'] {
  const r = card.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, hw: r.width / 2, hh: r.height / 2 }
}

export function lightRoom(palette: Ambient['palette'], card: Element, effect?: RoomEffect) {
  window.clearTimeout(clearTimer)
  const box = cardBox(card)
  current = { palette, effect, spot: { x: box.x, y: box.y + box.hh }, card: box }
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
