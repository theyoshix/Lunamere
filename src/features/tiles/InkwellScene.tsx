// The moving parts of Inkwell's card: fairy lights strung through her blanket
// fort (behind Lunaris), and the story she's writing rising off the page as
// ink (in front of her). The tales take turns: a dragon, a ship, a castle.
//
// Both are drawn on the backdrop's own 1200 x 600 canvas and scaled the same
// way (public/tiles/inkwell/room.svg), so they stay lined up with it. All the
// motion is CSS: it pauses with the hidden window, and under reduced motion
// the lights stay lit and the dragon holds still (theme/base.css).
import type { CSSProperties } from 'react'
import styles from './InkwellScene.module.css'

const CANVAS = { viewBox: '0 0 1200 600', preserveAspectRatio: 'xMidYMax slice', 'aria-hidden': true } as const

/** The wire's pins and how far it sags between them, just under the canopy's hem. */
const WIRE: { from: [number, number]; to: [number, number]; sag: number; bulbs: number }[] = [
  { from: [-30, 74], to: [300, 34], sag: 88, bulbs: 6 },
  { from: [300, 34], to: [700, 16], sag: 98, bulbs: 7 },
  { from: [700, 16], to: [1010, 32], sag: 84, bulbs: 6 },
  { from: [1010, 32], to: [1230, 82], sag: 70, bulbs: 4 },
]
const COLOURS = ['#ffd58a', '#ffc27a', '#ffe7b8', '#ffab8f']

const middle = ({ from, to, sag }: (typeof WIRE)[number]): [number, number] => [
  (from[0] + to[0]) / 2,
  (from[1] + to[1]) / 2 + 2 * sag,
]

const BULBS = WIRE.flatMap((span) => {
  const [mx, my] = middle(span)
  return Array.from({ length: span.bulbs }, (_, i) => {
    const t = (i + 0.7) / (span.bulbs + 0.4)
    const along = (a: number, b: number, c: number) => (1 - t) ** 2 * a + 2 * (1 - t) * t * b + t ** 2 * c
    return { x: along(span.from[0], mx, span.to[0]), y: along(span.from[1], my, span.to[1]) }
  })
})

export function FairyLights() {
  return (
    <svg className={styles.canvas} {...CANVAS}>
      <defs>
        {COLOURS.map((colour, i) => (
          <radialGradient key={colour} id={`fairy-${i}`}>
            <stop offset="0" stopColor={colour} stopOpacity="1" />
            <stop offset="0.25" stopColor={colour} stopOpacity="0.42" />
            <stop offset="1" stopColor={colour} stopOpacity="0" />
          </radialGradient>
        ))}
      </defs>
      {WIRE.map((span) => (
        <path
          key={span.from[0]}
          className={styles.wire}
          d={`M${span.from.join(' ')}Q${middle(span).join(' ')} ${span.to.join(' ')}`}
        />
      ))}
      {BULBS.map(({ x, y }, i) => (
        <g key={i} transform={`translate(${x.toFixed(1)} ${(y + 9).toFixed(1)})`}>
          <g className={styles.bulb} style={{ '--i': i, '--t': `${3 + ((i * 7) % 5) * 0.7}s` } as CSSProperties}>
            <circle r="52" fill={`url(#fairy-${i % COLOURS.length})`} />
            <ellipse rx="5" ry="8" fill="#fff1cf" />
          </g>
        </g>
      ))}
    </svg>
  )
}

/** Where the ink goes: from the nib, up the open space beside her. */
const STREAM = 'M1022 456C1064 430 1118 424 1112 376 1106 334 1044 346 1062 300 1074 270 1120 272 1112 234'
const DROPS = [
  [1034, 420, 5],
  [1088, 398, 3.5],
  [1126, 340, 5],
  [1052, 318, 3],
  [1090, 262, 4],
  [1136, 286, 3],
]

export function RisingInk() {
  return (
    <svg className={styles.ink} {...CANVAS}>
      <defs>
        <linearGradient id="ink-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e4dcff" />
          <stop offset="0.45" stopColor="#a47dff" />
          <stop offset="1" stopColor="#5a2bd8" />
        </linearGradient>
        <radialGradient id="ink-glow">
          <stop offset="0" stopColor="#8f63ff" stopOpacity="0.5" />
          <stop offset="1" stopColor="#8f63ff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="1010" cy="480" rx="150" ry="80" fill="url(#ink-glow)" />
      <ellipse cx="1098" cy="170" rx="120" ry="130" fill="url(#ink-glow)" />
      <path className={styles.stream} d={STREAM} />
      <path className={styles.flow} d={STREAM} pathLength={100} />
      {DROPS.map(([x, y, r], i) => (
        <circle key={i} className={styles.drop} cx={x} cy={y} r={r} style={{ '--i': i } as CSSProperties} />
      ))}
      <g transform="translate(1018 92)">
        <g className={styles.tale} data-tale="dragon">
          <path opacity="0.6" d="M70 54C48 40 42 16 50-8 56 4 64 8 74 8 70 16 72 24 80 28 76 34 80 42 88 46z" />
          <path d="M8 52C18 40 28 36 38 39L30 22 46 36 48 24 58 41C66 44 72 54 84 58 76 38 82 16 104 0 104 16 112 24 126 26 118 34 118 42 126 50 114 50 106 56 104 66 118 72 128 84 124 100 120 118 98 124 84 114 98 116 110 108 108 96 106 84 90 82 78 82L82 98 74 92 70 100 66 90C54 86 46 76 42 64 34 66 26 64 20 60L8 62 14 56z" />
          <path d="M84 114l-16 10 4-14z" />
          <circle cx="33" cy="48" r="2.6" className={styles.hole} />
        </g>
        <g className={styles.tale} data-tale="ship">
          <path d="M10 88H138C134 108 122 120 104 120H44C26 120 14 108 10 88zM120 88V74H140L138 88z" />
          <path d="M38 88V18h4V88zM76 88V4h4V88zM112 88V24h4V88z" />
          <path d="M34 24C14 34 12 62 22 80 30 74 36 74 38 78 34 60 34 42 34 24zM72 12C46 26 44 60 52 82 62 74 72 74 76 80 70 56 70 34 72 12zM109 30C88 40 86 64 94 80 102 74 108 74 112 78 108 62 108 46 109 30z" />
          <path d="M80 4l22 6-22 7zM10 88L-8 72 14 82z" />
        </g>
        <g className={styles.tale} data-tale="castle">
          <path d="M22 112V58H18V46h7v6h6v-6h7v6h6v-6h6v12h-4v12h12V40h-5V28h7v6h7v-6h8v6h7v-6h7v12h-5v30h12V58h-4V46h6v6h6v-6h7v6h6v-6h7v12h-4v54zM74 28L79 2 84 28zM24 46L34 20 44 46zM106 46L116 20 126 46z" />
          <path d="M79 2l16 5-16 6zM8 116C16 104 30 108 34 112 44 102 62 104 68 112 80 102 98 104 102 112 114 104 132 104 140 116 126 126 22 126 8 116z" />
          <path className={styles.hole} d="M66 112V94a9 9 0 0 1 18 0v18zM72 58a4 5 0 0 1 8 0v8h-8zM31 70a3 4 0 0 1 6 0v8h-6zM113 70a3 4 0 0 1 6 0v8h-6z" />
        </g>
      </g>
    </svg>
  )
}
