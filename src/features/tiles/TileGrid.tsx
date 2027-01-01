import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useDevCrash } from '@/lib/devCrash'
import { BOARD, isFamily } from './apps'
import { useDemoTiles } from './demoTiles'
import { FamilySpread, FamilyTile } from './Family'
import { BoardPager } from './BoardPager'
import { fitPages, type Packing } from './layout'
import { Tile } from './Tile'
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
  const apps = useDemoTiles(BOARD)
  const [areaRef, area] = useSize<HTMLDivElement>()
  const layout = useMemo(() => fitPages(apps.map((a) => a.size), area.width, area.height, packing), [apps, area.width, area.height, packing])

  const paged = layout.pages.length > 1
  const pageWidth = layout.columns * (layout.cell + layout.gap) - layout.gap
  // Centres the page in view; its neighbours show at the window's edges. Set
  // directly, not through a CSS variable: WebView2 applied that one late, and
  // the board opened off to the left.
  const pageSide = paged ? Math.max(0, Math.floor((area.width - pageWidth) / 2)) : undefined
  const pager = usePages(areaRef, layout.pages.length, pageWidth + layout.gap)

  // The family whose cards are out, over the board.
  const [spread, setSpread] = useState<string | null>(null)
  const family = apps.filter(isFamily).find((f) => f.id === spread)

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
    <section className={styles.board} aria-label="Your apps" data-aside={family !== undefined || undefined}>
      {/* layoutScroll: gliding tiles are measured with the scroll taken into account. */}
      <motion.div
        ref={areaRef}
        layoutScroll
        // Nothing on the board can be reached while a family's cards are out.
        inert={family !== undefined}
        className={styles.area}
        data-scrolls={layout.scrolls || undefined}
        data-paged={paged || undefined}
        // Pages settle there too. The 40 is the area's own padding.
        style={{ scrollPaddingInlineStart: pageSide === undefined ? undefined : 40 + pageSide }}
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
            paddingInline: pageSide,
            gridAutoRows: `${layout.cell}px`,
            gap: `${layout.rowGap}px ${layout.gap}px`,
            ['--row-gap' as string]: `${layout.rowGap}px`,
            ['--tile-radius-live' as string]: `${Math.round(Math.max(12, layout.cell * 0.13))}px`,
          }}
        >
          {apps.map((app, i) =>
            isFamily(app) ? (
              <FamilyTile
                key={app.id}
                family={app}
                index={i}
                place={layout.placements[i]}
                animateLayout={animateLayout}
                open={spread === app.id}
                onOpen={() => setSpread(app.id)}
              />
            ) : (
              <Tile key={app.id} app={app} index={i} place={layout.placements[i]} animateLayout={animateLayout} />
            ),
          )}
        </div>
      </motion.div>
      {paged && <BoardPager page={pager.page} pages={layout.pages.map((page) => page.map((i) => apps[i].name))} onGo={pager.go} />}
      <AnimatePresence>
        {family && <FamilySpread key={family.id} family={family} cell={layout.cell} gap={layout.gap} rowGap={layout.rowGap} onClose={() => setSpread(null)} />}
      </AnimatePresence>
    </section>
  )
}
