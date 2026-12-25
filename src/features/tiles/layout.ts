// Fits the tiles to the board: the fewer tiles, the bigger they are.
//
// Every column count from the widest tile up to "all in one row" is tried.
// For each, the tiles are packed (first fit, like CSS `grid-auto-flow: dense`),
// and the cell size is the largest that fits both the width and the height.
// The biggest cells win, but a layout with fewer rows is kept unless an extra
// row makes tiles clearly bigger (ROW_TOLERANCE). So one tile fills the board;
// two sit side by side, smaller; and once a second row is clearly better than
// squeezing them into one, the layout drops to two rows.
//
// Below MIN_CELL the board stops shrinking and scrolls instead.

import type { TileSize } from './apps'

export const SPANS: Record<TileSize, { w: number; h: number }> = {
  small: { w: 1, h: 1 },
  medium: { w: 2, h: 2 },
  wide: { w: 4, h: 2 },
  large: { w: 4, h: 4 },
}

/** Smallest cell before the board scrolls instead of shrinking. */
export const MIN_CELL = 84
/** Biggest cell: one small tile shouldn't fill a 4K screen. */
export const MAX_CELL = 420
/** Gap as a share of the cell, so spacing zooms with the tiles. */
const GAP_RATIO = 0.1
const MIN_GAP = 8
const MAX_GAP = 22
/** Rows sit further apart than columns: the figures' ears rise into the space. */
const ROW_GAP = 2.2
/** An extra row must make tiles at least this much bigger to be worth it. */
const ROW_TOLERANCE = 0.1

/**
 * `fill`: each tile takes the first free slot, so a later small tile can move
 * up into an earlier hole (CSS's `grid-auto-flow: dense`).
 * `ordered`: each tile goes after the one before it, never back; the board
 * reads in your order but can leave holes (CSS's default flow).
 */
export type Packing = 'fill' | 'ordered'

export interface Placement {
  col: number
  row: number
  w: number
  h: number
}

export interface BoardLayout {
  cell: number
  /** Between columns. */
  gap: number
  rowGap: number
  columns: number
  rows: number
  placements: Placement[]
  /** True when the tiles hit MIN_CELL and the board scrolls. */
  scrolls: boolean
}

const gapFor = (cell: number) => Math.round(Math.min(MAX_GAP, Math.max(MIN_GAP, cell * GAP_RATIO)))
const rowGapFor = (cell: number) => Math.round(gapFor(cell) * ROW_GAP)

/** Packs the tiles into `columns`; returns each tile's place and the row count. */
export function pack(sizes: TileSize[], columns: number, packing: Packing = 'fill'): { placements: Placement[]; rows: number } {
  const taken: boolean[][] = []
  const free = (r: number, c: number) => !taken[r]?.[c]
  const placements: Placement[] = []
  let rows = 0
  // Where the search starts: always the top-left for `fill`, just after the
  // previous tile for `ordered`.
  let cursor = { row: 0, col: 0 }

  for (const size of sizes) {
    const { w, h } = SPANS[size]
    const width = Math.min(w, columns)
    const start = packing === 'ordered' ? cursor : { row: 0, col: 0 }
    for (let r = start.row; ; r++) {
      let placed = false
      for (let c = r === start.row ? start.col : 0; c + width <= columns; c++) {
        let fits = true
        for (let dr = 0; dr < h && fits; dr++) for (let dc = 0; dc < width && fits; dc++) fits = free(r + dr, c + dc)
        if (!fits) continue
        for (let dr = 0; dr < h; dr++) for (let dc = 0; dc < width; dc++) (taken[r + dr] ??= [])[c + dc] = true
        placements.push({ col: c, row: r, w: width, h })
        rows = Math.max(rows, r + h)
        cursor = { row: r, col: c + width }
        placed = true
        break
      }
      if (placed) break
    }
  }
  return { placements, rows }
}

/** The biggest cell for `columns` x `rows` inside width x height. */
function cellFor(columns: number, rows: number, width: number, height: number) {
  // Solve with estimated gaps, then once more with the gaps that cell implies.
  let cell = Math.min(width / columns, height / rows)
  for (let i = 0; i < 2; i++) {
    cell = Math.min((width - gapFor(cell) * (columns - 1)) / columns, (height - rowGapFor(cell) * (rows - 1)) / rows)
  }
  return cell
}

const usedColumns = (placements: Placement[]) => Math.max(1, ...placements.map((p) => p.col + p.w))

/**
 * Whole pixels, and gaps that match the final cell, without overflowing:
 * rounding the cell can change its gaps, so shrink until both fit.
 */
function settle(cell: number, columns: number, rows: number, width: number, height: number) {
  let c = Math.floor(cell)
  while (
    c > MIN_CELL &&
    (columns * c + (columns - 1) * gapFor(c) > width || rows * c + (rows - 1) * rowGapFor(c) > height)
  ) {
    c--
  }
  return { cell: c, gap: gapFor(c), rowGap: rowGapFor(c) }
}

export function fitBoard(sizes: TileSize[], width: number, height: number, packing: Packing = 'ordered'): BoardLayout {
  if (!sizes.length || width <= 0 || height <= 0) {
    return { cell: MIN_CELL, gap: gapFor(MIN_CELL), rowGap: rowGapFor(MIN_CELL), columns: 1, rows: 0, placements: [], scrolls: false }
  }

  const widest = Math.max(...sizes.map((s) => SPANS[s].w))
  const oneRow = sizes.reduce((n, s) => n + SPANS[s].w, 0)

  const candidates: { columns: number; cell: number; packed: ReturnType<typeof pack> }[] = []
  for (let tried = widest; tried <= oneRow; tried++) {
    const packed = pack(sizes, tried, packing)
    // Size by the columns the tiles actually use: packing into 7 columns can
    // leave the last 3 empty, which would shrink the tiles and push the board
    // off centre for nothing.
    const columns = usedColumns(packed.placements)
    if (candidates.some((c) => c.columns === columns && c.packed.rows === packed.rows)) continue
    candidates.push({ columns, cell: cellFor(columns, packed.rows, width, height), packed })
  }
  // Zoom out before adding a row: among layouts within ROW_TOLERANCE of the
  // biggest cell, the one with the fewest rows wins (then the bigger cell).
  const biggest = Math.max(...candidates.map((c) => c.cell))
  const best = candidates
    .filter((c) => c.cell >= biggest * (1 - ROW_TOLERANCE))
    .sort((a, b) => a.packed.rows - b.packed.rows || b.cell - a.cell)[0]

  if (best.cell >= MIN_CELL) {
    const { cell, gap, rowGap } = settle(Math.min(best.cell, MAX_CELL), best.columns, best.packed.rows, width, height)
    return { cell, gap, rowGap, columns: best.columns, rows: best.packed.rows, placements: best.packed.placements, scrolls: false }
  }

  // Too many to fit: fix the cell at the minimum, fill the width, and scroll.
  const gap = gapFor(MIN_CELL)
  const columns = Math.max(widest, Math.floor((width + gap) / (MIN_CELL + gap)))
  const packed = pack(sizes, columns, packing)
  return { cell: MIN_CELL, gap, rowGap: rowGapFor(MIN_CELL), columns: usedColumns(packed.placements), rows: packed.rows, placements: packed.placements, scrolls: true }
}
