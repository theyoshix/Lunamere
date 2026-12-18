import { motion } from 'motion/react'
import { Download, ExternalLink, Play } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useDevCrash } from '@/lib/devCrash'
import { useContextMenu } from '@/ui/Menu'
import { APPS, type AppEntry } from './apps'
import { useDemoTiles } from './demoTiles'
import { Card } from './Card'
import { useCardPointer } from './useCardPointer'
import { fitBoard, type Packing, type Placement } from './layout'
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
  const layout = useMemo(() => fitBoard(apps.map((a) => a.size), area.width, area.height, packing), [apps, area.width, area.height, packing])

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
    <section className={styles.board}>
      <header className={styles.heading}>
        <h1 className={styles.title}>Your apps</h1>
        <span className={styles.count}>{apps.length}</span>
      </header>
      <div ref={areaRef} className={styles.area} data-scrolls={layout.scrolls || undefined}>
        <div
          className={styles.grid}
          style={{
            gridTemplateColumns: `repeat(${layout.columns}, ${layout.cell}px)`,
            gridAutoRows: `${layout.cell}px`,
            gap: `${layout.gap}px`,
            ['--tile-radius-live' as string]: `${Math.round(Math.max(12, layout.cell * 0.13))}px`,
          }}
        >
          {apps.map((app, i) => (
            <Tile key={app.id} app={app} index={i} place={layout.placements[i]} animateLayout={animateLayout} />
          ))}
        </div>
      </div>
    </section>
  )
}

function Tile({ app, index, place, animateLayout }: { app: AppEntry; index: number; place?: Placement; animateLayout: boolean }) {
  const openMenu = useContextMenu()
  const pointer = useCardPointer()

  const gridPlace: CSSProperties = place
    ? { gridColumn: `${place.col + 1} / span ${place.w}`, gridRow: `${place.row + 1} / span ${place.h}` }
    : {}

  return (
    <motion.button
      layout={animateLayout}
      className={styles.tile}
      style={{ ...gridPlace, ['--tile-accent' as string]: app.accent }}
      aria-label={`${app.name}, not installed`}
      initial={{ opacity: 0, y: 24, scale: 0.92 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        default: { type: 'spring', stiffness: 260, damping: 22, delay: 0.08 + Math.min(index, 8) * 0.07 },
        layout: { type: 'spring', stiffness: 300, damping: 30 },
      }}
      whileTap={{ scale: 0.97 }}
      onPointerMove={pointer.onPointerMove}
      onPointerLeave={pointer.onPointerLeave}
      onBlur={pointer.onPointerLeave}
      onContextMenu={(e) =>
        openMenu(e, [
          { label: 'Install', icon: <Download size={14} />, hint: 'soon', disabled: true },
          { label: 'Launch', icon: <Play size={14} />, hint: 'soon', disabled: true },
          'separator',
          { label: 'Open on GitHub', icon: <ExternalLink size={14} />, hint: 'soon', disabled: true },
        ])
      }
    >
      <Card app={app} pointer={pointer} />
    </motion.button>
  )
}
