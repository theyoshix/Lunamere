// An app's card on the board, and everything you can do to it: click to
// install, launch or switch to it; right-click for the rest. Card.tsx draws it.
import { AnimatePresence, motion } from 'motion/react'
import { AppWindow, ArrowUp, CircleX, Clock, Download, ExternalLink, HardDrive, Info, Play, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { cardBox, dimRoom, holdRoom, lightRoom } from '@/features/ambient/ambient'
import { cancelInstallOf, openReleases, openStorage, primaryAction, requestUninstall, updateAppOf } from '@/features/apps/actions'
import { updateOf, useAppStatus, type AppStatus } from '@/features/apps/status'
import { useContextMenu } from '@/ui/Menu'
import type { AppEntry } from './apps'
import { Card, StatusPill } from './Card'
import { LaunchBurst, type Burst } from './LaunchBurst'
import type { Placement } from './layout'
import { useCardPointer } from './useCardPointer'
import styles from './TileGrid.module.css'

/** What a screen reader hears for a card. */
function describe(app: AppEntry, status: AppStatus): string {
  if (app.soon) return `${app.name}, coming soon.`
  switch (status.kind) {
    case 'notInstalled':
      return `${app.name}, not installed. Press to install.`
    case 'installing':
    case 'updating':
      return `${app.name}, ${status.phase}, ${Math.floor(status.progress * 100)} percent.`
    case 'installed':
      return `${app.name}, version ${status.version}${status.update ? `, ${status.update} available` : ''}. Press to launch.`
    case 'launching':
      return `${app.name}, launching.`
    case 'running':
      return `${app.name}, running. Press to switch to it.`
    case 'uninstalling':
      return `${app.name}, uninstalling.`
  }
}

interface Props {
  app: AppEntry
  index: number
  place?: Placement
  animateLayout: boolean
  /** Dealt out by a family's card, which moves it in: it makes no entrance of its own. */
  dealt?: boolean
}

export function Tile({ app, index, place, animateLayout, dealt }: Props) {
  const openMenu = useContextMenu()
  const pointer = useCardPointer()
  const status = useAppStatus(app.id)
  /** The card turned over to its details, from the menu. */
  const [details, setDetails] = useState(false)
  const [burst, setBurst] = useState<Burst | null>(null)
  const ref = useRef<HTMLButtonElement>(null)

  // Launching: the burst starts from the card's centre, and the room takes
  // the app's colours while it plays.
  const launching = status.kind === 'launching'
  useEffect(() => {
    const el = ref.current
    if (!launching || !el) return
    setBurst({ id: Date.now(), card: cardBox(el), palette: app.palette, effect: app.effect })
    lightRoom(app.palette, el, app.effect)
  }, [launching, app.palette, app.effect])

  // Details stay up until the pointer leaves the card (see leave), a press
  // lands somewhere else, Escape, or the window loses focus.
  useEffect(() => {
    if (!details) return
    const close = () => setDetails(false)
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) close()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // Only this: the same press shouldn't also put a family's cards away.
      e.preventDefault()
      close()
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('blur', close)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('blur', close)
    }
  }, [details])

  const gridPlace: CSSProperties = place
    ? { gridColumn: `${place.col + 1} / span ${place.w}`, gridRow: `${place.row + 1} / span ${place.h}` }
    : {}

  const enter = (el: HTMLElement) => {
    lightRoom(app.palette, el, app.effect)
  }
  const leave = () => {
    setDetails(false)
    pointer.onPointerLeave()
    dimRoom()
  }

  const busy = status.kind === 'installing' || status.kind === 'updating' || status.kind === 'launching' || status.kind === 'uninstalling'
  // Until the installer itself runs, nothing has touched the system yet.
  const cancellable = (status.kind === 'installing' || status.kind === 'updating') && status.phase !== 'installing'
  const installed = status.kind === 'installed' || status.kind === 'running' || status.kind === 'launching'
  const update = updateOf(status)
  const running = status.kind === 'running'

  return (
    <motion.div
      layout={animateLayout}
      transition={{ layout: { type: 'spring', stiffness: 300, damping: 30 } }}
      className={styles.cell}
      style={{ ...gridPlace, ['--tile-accent' as string]: app.accent }}
      data-launching={launching || undefined}
    >
    <motion.button
      ref={ref}
      data-app={app.id}
      className={styles.tile}
      aria-label={describe(app, status)}
      aria-busy={busy || undefined}
      aria-disabled={app.soon || undefined}
      initial={dealt ? false : { opacity: 0, y: 24, scale: 0.92 }}
      animate={{ opacity: 1, y: 0, scale: launching ? 1.05 : 1 }}
      transition={{
        default: { type: 'spring', stiffness: 260, damping: 22, delay: 0.08 + Math.min(index, 8) * 0.07 },
        scale: { type: 'spring', stiffness: 260, damping: 18 },
      }}
      whileTap={app.soon ? undefined : { scale: 0.97 }}
      onClick={() => !app.soon && void primaryAction(app)}
      onPointerMove={pointer.onPointerMove}
      onPointerEnter={(e) => enter(e.currentTarget)}
      onPointerLeave={leave}
      onFocus={(e) => enter(e.currentTarget)}
      onBlur={leave}
      onContextMenu={(e) => {
        // The room stays on this app while its menu is open.
        const release = holdRoom(app, ref.current)
        const look = {
          accent: app.accent,
          heading: `Nº ${String(app.number).padStart(2, '0')} · ${app.name}`,
          onClose: release,
        }
        if (app.soon) return openMenu(e, [{ label: 'Coming soon', icon: <Clock size={14} />, disabled: true }], look)
        openMenu(e, [
          status.kind === 'installing' || status.kind === 'updating'
            ? {
                label: status.kind === 'updating' ? 'Cancel update' : 'Cancel install',
                icon: <CircleX size={14} />,
                hint: cancellable ? undefined : 'too late to stop',
                disabled: !cancellable,
                onSelect: () => void cancelInstallOf(app),
              }
            : status.kind === 'notInstalled'
            ? { label: 'Install…', icon: <Download size={14} />, onSelect: () => void primaryAction(app) }
            : status.kind === 'running'
              ? { label: 'Switch to', icon: <AppWindow size={14} />, onSelect: () => void primaryAction(app) }
              : { label: 'Launch', icon: <Play size={14} />, disabled: status.kind !== 'installed', onSelect: () => void primaryAction(app) },
          ...(update
            ? [
                {
                  label: `Update to ${update}`,
                  icon: <ArrowUp size={14} />,
                  // Updating an open app would force-close it.
                  hint: running ? 'close it first' : undefined,
                  disabled: running,
                  onSelect: () => void updateAppOf(app),
                },
              ]
            : []),
          ...(installed ? [{ label: 'Details', icon: <Info size={14} />, onSelect: () => setDetails(true) }] : []),
          'separator',
          { label: 'Open on GitHub', icon: <ExternalLink size={14} />, onSelect: () => void openReleases(app) },
          { label: 'Storage…', icon: <HardDrive size={14} />, onSelect: () => openStorage(app) },
          ...(installed
            ? [
                'separator' as const,
                {
                  label: 'Uninstall',
                  icon: <Trash2 size={14} />,
                  danger: true,
                  // Uninstalling an open app would force-close it.
                  hint: status.kind === 'installed' ? undefined : 'close it first',
                  disabled: status.kind !== 'installed',
                  onSelect: () => requestUninstall(app),
                },
              ]
            : []),
        ], look)
      }}
    >
      {/* Only the top row has open space above it for figures to break into. */}
      <Card app={app} pointer={pointer} status={status} details={details} breakOut={!place || place.row === 0} pills={app.soon ? <StatusPill status={status} soon /> : undefined} />
      {burst && <LaunchBurst key={burst.id} burst={burst} onDone={() => setBurst(null)} />}
    </motion.button>
    {/* Beside the card, not inside it: a button can't hold another button. */}
    <AnimatePresence>
      {cancellable && (
        <motion.button
          key="cancel"
          className={styles.cancel}
          aria-label={`Cancel ${status.kind === 'updating' ? 'updating' : 'installing'} ${app.name}`}
          data-tip={status.kind === 'updating' ? 'Cancel update' : 'Cancel install'}
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.6 }}
          transition={{ type: 'spring', stiffness: 420, damping: 24 }}
          onClick={() => void cancelInstallOf(app)}
        >
          <X size={14} strokeWidth={2.6} />
          Cancel
        </motion.button>
      )}
      {update && !busy && (
        <motion.button
          key="update"
          className={`${styles.cancel} ${styles.update}`}
          aria-label={running ? `Close ${app.name} to update it to ${update}` : `Update ${app.name} to ${update}`}
          data-tip={running ? `Close ${app.name} first, then update to ${update}` : `Update to ${update}`}
          aria-disabled={running || undefined}
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.6 }}
          transition={{ type: 'spring', stiffness: 420, damping: 24 }}
          onClick={() => !running && void updateAppOf(app)}
        >
          <ArrowUp size={14} strokeWidth={2.6} />
          Update
        </motion.button>
      )}
    </AnimatePresence>
    </motion.div>
  )
}
