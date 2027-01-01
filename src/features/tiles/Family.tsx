// A card that stands for several apps of one name, and the way it opens.
//
// Clicking it deals its apps' cards out of it: they start where it is, fanned
// like a small deck, and glide to the middle of the window at the size every
// card on the board has. Putting them away plays it backwards. The cards that
// come out are ordinary ones (Tile.tsx), with their own clicks and menus.
// A family with a `partAt` line comes apart there instead: a ring spreads
// along it, and each half opens into a card.
//
// Under reduced motion they fade in place instead of travelling.
import { animate, motion, useIsPresent, usePresence, useReducedMotionConfig, type Easing } from 'motion/react'
import { X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react'
import { dimRoom, lightRoom, useRoomBase } from '@/features/ambient/ambient'
import { updateOf, useAppStatus, type AppStatus } from '@/features/apps/status'
import type { AppEntry, Family } from './apps'
import { Card, StatusPill } from './Card'
import { SPANS, type Placement } from './layout'
import { Tile } from './Tile'
import { useCardPointer } from './useCardPointer'
import grid from './TileGrid.module.css'
import styles from './Family.module.css'

/** Degrees between one card and the next while they're still a deck. */
const FAN = 7
/** Seconds between one card leaving and the next. */
const STAGGER = 0.07
/** How long the cards take to go back in. */
const AWAY = 0.34
/** Seconds for a card to part along its line and both halves to arrive, and how much of that is the parting. */
const PART = 0.92
const PARTING = 0.15

const NOT_INSTALLED: AppStatus = { kind: 'notInstalled' }
const cardOf = (family: Family) => document.querySelector<HTMLElement>(`[data-app="${CSS.escape(family.id)}"]`)

interface TileProps {
  family: Family
  index: number
  place?: Placement
  animateLayout: boolean
  open: boolean
  onOpen: () => void
}

/** The card on the board. */
export function FamilyTile({ family, index, place, animateLayout, open, onOpen }: TileProps) {
  const pointer = useCardPointer()
  const gridPlace: CSSProperties = place
    ? { gridColumn: `${place.col + 1} / span ${place.w}`, gridRow: `${place.row + 1} / span ${place.h}` }
    : {}
  const leave = () => {
    pointer.onPointerLeave()
    dimRoom()
  }

  return (
    <motion.div
      layout={animateLayout}
      transition={{ layout: { type: 'spring', stiffness: 300, damping: 30 } }}
      className={`${grid.cell} ${styles.family}`}
      style={{ ...gridPlace, ['--tile-accent' as string]: family.accent }}
      data-open={open || undefined}
    >
      <motion.button
        data-app={family.id}
        className={grid.tile}
        aria-label={`${family.name}: ${family.apps.length} apps. Press to choose one.`}
        aria-haspopup="dialog"
        aria-expanded={open}
        initial={{ opacity: 0, y: 24, scale: 0.92 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 22, delay: 0.08 + Math.min(index, 8) * 0.07 }}
        whileTap={{ scale: 0.97 }}
        onClick={onOpen}
        onPointerMove={pointer.onPointerMove}
        onPointerEnter={(e) => lightRoom(family.palette, e.currentTarget, family.effect)}
        onPointerLeave={leave}
        onFocus={(e) => lightRoom(family.palette, e.currentTarget, family.effect)}
        onBlur={leave}
      >
        {/* The edges of the cards underneath, so it reads as more than one. */}
        {family.apps.slice(1).map((app, i) => (
          <span key={app.id} className={styles.under} style={{ ['--n' as string]: i + 1, ['--under' as string]: app.accent }} aria-hidden />
        ))}
        <Card
          app={family}
          pointer={pointer}
          status={NOT_INSTALLED}
          details={false}
          breakOut={!place || place.row === 0}
          pills={
            <span className={styles.pills}>
              {family.apps.map((app) => (
                <MemberPill key={app.id} app={app} />
              ))}
            </span>
          }
        />
      </motion.button>
    </motion.div>
  )
}

/** One app's state on the family's card. */
function MemberPill({ app }: { app: AppEntry }) {
  const status = useAppStatus(app.id)
  return (
    <span className={styles.member} style={{ ['--tile-accent' as string]: app.accent }} data-update={updateOf(status) ? true : undefined}>
      <StatusPill status={status} of={app.cardName ?? app.name} soon={app.soon} />
    </span>
  )
}

interface SpreadProps {
  family: Family
  /** The board's measures, so these cards are the size of all the others. */
  cell: number
  gap: number
  rowGap: number
  onClose: () => void
}

/** Its apps' cards, out over the board. */
export function FamilySpread({ family, cell, gap, rowGap, onClose }: SpreadProps) {
  useRoomBase(family)
  const root = useRef<HTMLDivElement>(null)
  const titleId = `${family.id}-title`
  const present = useIsPresent()
  const { w, h } = SPANS[family.size]
  const size = { width: w * cell + (w - 1) * gap, height: h * cell + (h - 1) * rowGap }
  const parts = family.partAt !== undefined && family.apps.length === 2

  // Keys go to the cards while they're out, and back to the family's after.
  // To the whole spread, not its first card: that would light one up unasked.
  useEffect(() => {
    root.current?.focus({ preventScroll: true })
    return () => cardOf(family)?.focus({ preventScroll: true })
  }, [family])

  // Escape puts them away, unless it was meant for something on top of them.
  useEffect(() => {
    if (!present) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      const above = [...document.querySelectorAll('[role="menu"], [aria-modal="true"]')].some((el) => el !== root.current)
      if (!above) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [present, onClose])

  return (
    <div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
      className={styles.spread}
      data-leaving={!present || undefined}
      style={{
        ['--tile-accent' as string]: family.accent,
        ['--tile-radius-live' as string]: `${Math.round(Math.max(12, cell * 0.13))}px`,
        ['--row-gap' as string]: `${rowGap}px`,
      }}
      // Anywhere but a card or a button.
      onClick={(e) => {
        // Not while they're on their way: that's the second half of a double click.
        if (!(e.target as Element).closest('button') && !root.current?.querySelector('[data-moving]')) onClose()
      }}
    >
      {parts && <WaterRing family={family} />}
      <motion.header
        className={styles.heading}
        initial={{ opacity: 0, y: -14 }}
        animate={{ opacity: 1, y: 0, transition: { delay: 0.16, duration: 0.35, ease: [0.2, 0.9, 0.3, 1] } }}
        exit={{ opacity: 0, y: -10, transition: { duration: 0.16 } }}
      >
        <h2 id={titleId} className={styles.title}>
          {family.name}
        </h2>
        <button className={styles.close} data-tip="Back to the board" aria-label="Back to the board" onClick={onClose}>
          <X size={18} />
        </button>
      </motion.header>
      <div className={styles.cards} style={{ gap: `${rowGap}px ${gap}px` }}>
        {family.apps.map((app, i) => (
          <Dealt key={app.id} family={family} index={i} count={family.apps.length} size={size}>
            <Tile app={app} index={i} animateLayout={false} dealt />
          </Dealt>
        ))}
      </div>
    </div>
  )
}

/** Rings spreading over the water from the line the card parts on. */
function WaterRing({ family }: { family: Family }) {
  const ref = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotionConfig() ?? false
  useLayoutEffect(() => {
    const el = ref.current
    const from = cardOf(family)?.parentElement?.getBoundingClientRect()
    if (!el || !from) return
    const page = el.offsetParent?.getBoundingClientRect()
    el.style.left = `${from.left + from.width / 2 - (page?.left ?? 0)}px`
    el.style.top = `${from.top + from.height * (family.partAt ?? 0.5) - (page?.top ?? 0)}px`
  }, [family])
  if (reduced) return null
  return (
    <div ref={ref} className={styles.water} aria-hidden>
      {[0, 1, 2].map((i) => (
        <span key={i} style={{ ['--i' as string]: i }} />
      ))}
    </div>
  )
}

interface DealtProps {
  family: Family
  index: number
  count: number
  size: { width: number; height: number }
  children: React.ReactNode
}

/** One card on its way out of the family's, and back into it. */
function Dealt({ family, index, count, size, children }: DealtProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [present, gone] = usePresence()
  const reduced = useReducedMotionConfig() ?? false

  // How far the family's card is from this one's place. Both are measured when
  // it's needed: the window may have changed size in between.
  const deck = () => {
    const el = ref.current
    const from = cardOf(family)?.parentElement
    if (!el || !from) return { x: 0, y: 0 }
    const [a, b] = [from.getBoundingClientRect(), el.parentElement!.getBoundingClientRect()]
    return {
      x: a.left + a.width / 2 - (b.left + el.offsetLeft + el.offsetWidth / 2),
      y: a.top + a.height / 2 - (b.top + el.offsetTop + el.offsetHeight / 2),
    }
  }
  const tilt = (index - (count - 1) / 2) * FAN
  // Its half of a card that parts, as what's cut off each side. Open leaves
  // room for what breaks out of the top, and for its shadow.
  const line = count === 2 ? family.partAt : undefined
  const open = 'inset(-40% -12% -25% -12%)'
  const half =
    line === undefined ? '' : index === 0 ? `inset(-40% 0% ${(100 - line * 100).toFixed(1)}% 0%)` : `inset(${(line * 100).toFixed(1)}% 0% 0% 0%)`

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    if (reduced) {
      const fade = animate(el, { opacity: present ? [0, 1] : 0 }, { duration: 0.2 })
      if (!present) void fade.then(() => gone?.())
      return () => fade.stop()
    }
    const { x, y } = deck()
    // Until it lands, it ignores the pointer: passing under it, each card would light the room in turn.
    const arrived = () => delete el.dataset.moving
    el.dataset.moving = ''
    if (present && half) {
      // The halves ease off each other, then open out on the way to their places.
      const apart = (index === 0 ? -1 : 1) * 20
      el.style.opacity = '1'
      const ease: [Easing, Easing] = ['easeOut', [0.55, 0, 0.12, 1]]
      const out = animate(
        el,
        { x: [x, x, 0], y: [y, y + apart, 0], clipPath: [half, half, open] },
        { duration: PART, times: [0, PARTING, 1], ease },
      )
      void out.then(() => {
        el.style.clipPath = ''
        arrived()
      })
      return () => out.stop()
    }
    if (present) {
      const delay = index * STAGGER
      const out = animate(
        el,
        { x: [x, 0], y: [y, 0], rotate: [tilt, 0], scale: [0.94, 1], opacity: [0, 1] },
        {
          default: { type: 'spring', stiffness: 150, damping: 20, delay },
          rotate: { type: 'spring', stiffness: 120, damping: 11, delay },
          opacity: { duration: 0.14, delay },
        },
      )
      void out.then(arrived)
      return () => out.stop()
    }
    if (half) {
      const shut = animate(
        el,
        { x, y, clipPath: [open, half], opacity: [1, 1, 0] },
        { default: { duration: AWAY + 0.08, ease: [0.5, 0, 0.2, 1] }, opacity: { duration: AWAY + 0.2, times: [0, 0.8, 1] } },
      )
      void shut.then(() => gone?.())
      return () => shut.stop()
    }
    // The last one out is the first one back.
    const delay = (count - 1 - index) * (STAGGER / 2)
    const back = animate(
      el,
      { x, y, rotate: tilt, scale: 0.94, opacity: 0 },
      {
        default: { duration: AWAY, ease: [0.5, 0, 0.2, 1], delay },
        opacity: { duration: 0.12, delay: delay + AWAY - 0.1 },
      },
    )
    void back.then(() => gone?.())
    return () => back.stop()
    // Only coming and going moves it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [present])

  return (
    <div ref={ref} className={styles.dealt} style={{ ...size, zIndex: count - index }}>
      {children}
    </div>
  )
}
