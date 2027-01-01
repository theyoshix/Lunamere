// Dev builds only: Ctrl+Shift+Up adds a demo tile and Ctrl+Shift+Down removes
// one, to watch the board zoom and turn pages. Release builds return the apps unchanged.
import { useEffect, useState } from 'react'
import { isFamily, type BoardTile, type Foil, type TileSize } from './apps'

const FOILS: Foil[] = ['holo', 'galaxy', 'etched']
const CYCLE: TileSize[] = ['wide', 'wide', 'wide', 'wide', 'wide', 'medium', 'small', 'medium', 'large', 'small']

export function useDemoTiles(apps: BoardTile[]): BoardTile[] {
  const [extra, setExtra] = useState(0)

  useEffect(() => {
    if (!import.meta.env.DEV) return
    const onKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey || !e.shiftKey) return
      if (e.key === 'ArrowUp') setExtra((n) => n + 1)
      else if (e.key === 'ArrowDown') setExtra((n) => Math.max(-apps.length + 1, n - 1))
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [apps.length])

  if (!import.meta.env.DEV || extra === 0) return apps
  if (extra < 0) return apps.slice(0, apps.length + extra)
  const bases = apps.filter((tile) => !isFamily(tile))
  return [
    ...apps,
    ...Array.from({ length: extra }, (_, i) => {
      const base = bases[i % bases.length]
      return { ...base, id: `demo-${i}`, name: `Demo ${i + 1}`, tagline: `A ${CYCLE[i % CYCLE.length]} tile`, size: CYCLE[i % CYCLE.length], number: apps.length + i + 1, art: { ...base.art, foil: FOILS[i % FOILS.length] } }
    }),
  ]
}
