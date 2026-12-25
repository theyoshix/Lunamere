import { AnimatePresence, motion } from 'motion/react'
import { AppWindow, CircleX, Download, ExternalLink, HardDrive, Info, Play, Trash2, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useDevCrash } from '@/lib/devCrash'
import { useContextMenu } from '@/ui/Menu'
import { APPS, type AppEntry } from './apps'
import { useDemoTiles } from './demoTiles'
import { cardBox, dimRoom, holdRoom, lightRoom } from '@/features/ambient/ambient'
import { cancelInstallOf, openReleases, openStorage, primaryAction, requestUninstall } from '@/features/apps/actions'
import { useAppStatus, type AppStatus } from '@/features/apps/status'
import { Card } from './Card'
import { LaunchBurst, type Burst } from './LaunchBurst'
import { useCardPointer } from './useCardPointer'
import { BoardPager } from './BoardPager'
import { fitPages, type Packing, type Placement } from './layout'
import { usePages } from './usePages'
import styles from './TileGrid.module.css'

/** Watches an element's content box. */
function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setSize((s) => (s.width === width && s.height === height ? s : { width, height }))
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return [ref, size] as const
}

export function TileGrid({ packing }: { packing: Packing }) {
  useDevCrash('board')
  const apps = useDemoTiles(APPS)
  const [areaRef, area] = useSize<HTMLDivElement>()
  const layout = useMemo(() => fitPages(apps.map((a) => a.size), area.width, area.height, packing), [apps, area.width, area.height, packing])

  const paged = layout.pages.length > 1
  const pageWidth = layout.columns * (layout.cell + layout.gap) - layout.gap
  const pager = usePages(areaRef, layout.pages.length, pageWidth + layout.gap)

  // Tiles glide to their new size and place when the count or packing changes, but not
  // while the window is being resized (that would lag behind the edge).
  const [animateLayout, setAnimateLayout] = useState(false)
  const key = `${apps.length}:${packing}`
  const previous = useRef(key)
  useEffect(() => {
    if (previous.current === key) return
    previous.current = key
    setAnimateLayout(true)
    const t = window.setTimeout(() => setAnimateLayout(false), 700)
    return () => window.clearTimeout(t)
  }, [key])

  return (
    <section className={styles.board} aria-label="Your apps">
      {/* layoutScroll: gliding tiles are measured with the scroll taken into account. */}
      <motion.div
        ref={areaRef}
        layoutScroll
        className={styles.area}
        data-scrolls={layout.scrolls || undefined}
        data-paged={paged || undefined}
        // Tabbing to a card on another page turns to it. A click doesn't: that card is already in view.
        onFocus={(e) => {
          if (!paged || !e.target.matches(':focus-visible')) return
          const index = apps.findIndex((app) => app.id === e.target.dataset.app)
          const page = layout.pages.findIndex((tiles) => tiles.includes(index))
          if (page >= 0) pager.go(page)
        }}
      >
        <div
          className={styles.grid}
          style={{
            gridTemplateColumns: `repeat(${paged ? Math.max(...layout.placements.map((p) => p.col + p.w)) : layout.columns}, ${layout.cell}px)`,
            // Centres the page in view; its neighbours show at the window's edges.
            ['--page-side' as string]: paged ? `${Math.max(0, Math.floor((area.width - pageWidth) / 2))}px` : undefined,
            gridAutoRows: `${layout.cell}px`,
            gap: `${layout.rowGap}px ${layout.gap}px`,
            ['--row-gap' as string]: `${layout.rowGap}px`,
            ['--tile-radius-live' as string]: `${Math.round(Math.max(12, layout.cell * 0.13))}px`,
          }}
        >
          {apps.map((app, i) => (
            <Tile key={app.id} app={app} index={i} place={layout.placements[i]} animateLayout={animateLayout} />
          ))}
        </div>
      </motion.div>
      {paged && <BoardPager page={pager.page} pages={layout.pages.map((page) => page.map((i) => apps[i].name))} onGo={pager.go} />}
    </section>
  )
}

/** What a screen reader hears for a card. */
function describe(app: AppEntry, status: AppStatus): string {
  switch (status.kind) {
    case 'notInstalled':
      return `${app.name}, not installed. Press to install.`
    case 'installing':
      return `${app.name}, ${status.phase}, ${Math.floor(status.progress * 100)} percent.`
    case 'installed':
      return `${app.name}, version ${status.version}. Press to launch.`
    case 'launching':
      return `${app.name}, launching.`
    case 'running':
      return `${app.name}, running. Press to switch to it.`
    case 'uninstalling':
      return `${app.name}, uninstalling.`
  }
}

function Tile({ app, index, place, animateLayout }: { app: AppEntry; index: number; place?: Placement; animateLayout: boolean }) {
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
      if (e.key === 'Escape') close()
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey)
    window.addEventListener('blur', close)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey)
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

  const busy = status.kind === 'installing' || status.kind === 'launching' || status.kind === 'uninstalling'
  // Until the installer itself runs, nothing has touched the system yet.
  const cancellable = status.kind === 'installing' && status.phase !== 'installing'
  const installed = status.kind === 'installed' || status.kind === 'running' || status.kind === 'launching'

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
      initial={{ opacity: 0, y: 24, scale: 0.92 }}
      animate={{ opacity: 1, y: 0, scale: launching ? 1.05 : 1 }}
      transition={{
        default: { type: 'spring', stiffness: 260, damping: 22, delay: 0.08 + Math.min(index, 8) * 0.07 },
        scale: { type: 'spring', stiffness: 260, damping: 18 },
      }}
      whileTap={{ scale: 0.97 }}
      onClick={() => void primaryAction(app)}
      onPointerMove={pointer.onPointerMove}
      onPointerEnter={(e) => enter(e.currentTarget)}
      onPointerLeave={leave}
      onFocus={(e) => enter(e.currentTarget)}
      onBlur={leave}
      onContextMenu={(e) => {
        // The room stays on this app while its menu is open.
        const release = holdRoom(app, ref.current)
        openMenu(e, [
          status.kind === 'installing'
            ? {
                label: 'Cancel install',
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
        ], {
          accent: app.accent,
          heading: `Nº ${String(app.number).padStart(2, '0')} · ${app.name}`,
          onClose: release,
        })
      }}
    >
      {/* Only the top row has open space above it for figures to break into. */}
      <Card app={app} pointer={pointer} status={status} details={details} breakOut={!place || place.row === 0} />
      {burst && <LaunchBurst key={burst.id} burst={burst} onDone={() => setBurst(null)} />}
    </motion.button>
    {/* Beside the card, not inside it: a button can't hold another button. */}
    <AnimatePresence>
      {cancellable && (
        <motion.button
          className={styles.cancel}
          aria-label={`Cancel installing ${app.name}`}
          data-tip="Cancel install"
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
    </AnimatePresence>
    </motion.div>
  )
}
