// A tile as a collectable card. Layers, back to front:
//   clip     backdrop art, foil, scanlines (clipped to the card)
//   frame    the inner border
//   edge     a holographic rim
//   figure   the cut-out character or emblem, which can break out above the card
//   face     number, status, name, tagline
//   glare    light that follows the pointer
// The card tilts toward the pointer and its layers sit at different depths,
// so they shift against each other. With reduced motion the card stays flat,
// but the foil and glare still follow the pointer: it looks alive while still.
import { motion, useMotionTemplate, useTransform } from 'motion/react'
import { Download } from 'lucide-react'
import type { AppEntry } from './apps'
import styles from './Card.module.css'
import type { CardPointer } from './useCardPointer'

export function Card({ app, pointer }: { app: AppEntry; pointer: CardPointer }) {
  const { rotateX, rotateY, x, y } = pointer

  // The light's position for the CSS layers: as a percentage, and as a pixel
  // offset from centre (for the glitter, which tiles in pixels).
  const px = useTransform(x, (v) => v * 100)
  const py = useTransform(y, (v) => v * 100)
  const dx = useTransform(x, (v) => (v - 0.5) * 60)
  const dy = useTransform(y, (v) => (v - 0.5) * 60)
  const angle = useTransform(x, (v) => v * 360)
  // Brighter the further the light is from the card's centre.
  const hyp = useTransform([x, y], ([a, b]: number[]) => Math.min(1, Math.hypot(a - 0.5, b - 0.5) * 2))

  const style = {
    rotateX,
    rotateY,
    transformPerspective: 900,
    '--px': useMotionTemplate`${px}%`,
    '--py': useMotionTemplate`${py}%`,
    '--dx': useMotionTemplate`${dx}px`,
    '--dy': useMotionTemplate`${dy}px`,
    '--angle': useMotionTemplate`${angle}deg`,
    '--hyp': hyp,
    '--tile-accent': app.accent,
  } as const

  const { figure } = app.art

  return (
    <motion.div className={styles.card} style={style as never}>
      <div className={styles.clip}>
        <div className={styles.backdrop} style={{ background: app.art.backdrop }} />
        <div className={styles.foil} data-foil={app.art.foil} />
        <div className={styles.scan} />
      </div>
      <div className={styles.frame} />
      <div className={styles.edge} />

      {figure && (
        <div className={styles.figureClip} data-pose={figure.pose}>
          <img className={styles.figure} src={figure.src} alt="" draggable={false} />
        </div>
      )}

      {/* A size container: everything inside scales with the card. */}
      <div className={styles.face} data-has-figure={figure ? true : undefined}>
        <div className={styles.top}>
          <span className={styles.number}>Nº {String(app.number).padStart(2, '0')}</span>
          <span className={styles.status}>
            <Download className={styles.statusIcon} />
            Not installed
          </span>
        </div>
        <div className={styles.meta}>
          <span className={styles.name} data-text={app.name}>
            {app.name}
          </span>
          <span className={styles.tagline}>{app.tagline}</span>
        </div>
      </div>

      <div className={styles.glare} />
    </motion.div>
  )
}
