// Which app's colours the room is showing, and where its light falls.
// Cards set it on hover and focus; AmbientField draws it.
import { useEffect, useSyncExternalStore } from 'react'

/** An app's own effect in the room, drawn on top of its colours. */
export type RoomEffect = 'hexShield' | 'ink' | 'hearth' | 'hologram' | 'pond' | 'threads' | 'afterimage'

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
/** A dialog or menu for one app keeps the room on that app while it's open. */
let held: { owner: symbol; ambient: Ambient } | null = null
/** What the room rests on between hovers, while a family's cards are out. */
let base: Ambient | null = null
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

function ambientOf(app: Pick<RoomApp, 'palette' | 'effect'>, card: Element): Ambient {
  const box = cardBox(card)
  return { palette: app.palette, effect: app.effect, spot: { x: box.x, y: box.y + box.hh }, card: box }
}

interface RoomApp {
  id: string
  palette: Ambient['palette']
  effect?: RoomEffect
}

/**
 * Keeps the room lit for an app, from its card, until the returned release
 * is called; hover changes underneath wait until then. The card is found by
 * its data-app attribute unless given.
 */
export function holdRoom(app: RoomApp, card?: Element | null): () => void {
  const el = card ?? document.querySelector(`[data-app="${CSS.escape(app.id)}"]`)
  if (!el) return () => {}
  const owner = Symbol(app.id)
  held = { owner, ambient: ambientOf(app, el) }
  emit()
  return () => {
    if (held?.owner !== owner) return
    held = null
    emit()
  }
}

/**
 * While mounted, the room rests on these colours instead of the skin's,
 * lit from the middle of the window; hovering a card still takes it over.
 */
export function useRoomBase({ palette, effect }: Pick<RoomApp, 'palette' | 'effect'>) {
  useEffect(() => {
    const [x, y] = [window.innerWidth / 2, window.innerHeight / 2]
    const mine: Ambient = { palette, effect, spot: { x, y: y * 1.5 }, card: { x, y, hw: x * 0.7, hh: y * 0.4 } }
    base = mine
    emit()
    return () => {
      if (base !== mine) return
      base = null
      emit()
    }
  }, [palette, effect])
}

/** Holds the room on an app while it's given (a dialog for that app is open). */
export function useHeldRoom(app: RoomApp | null) {
  useEffect(() => (app ? holdRoom(app) : undefined), [app])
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
    () => held?.ambient ?? current ?? base,
  )
}
