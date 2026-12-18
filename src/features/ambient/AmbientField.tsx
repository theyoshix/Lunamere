// The room behind the board. At rest it is true black with a few motes
// drifting through. While a card is hovered or focused, the room comes alive
// in that app's palette: drifting colour, a wash, and a pool of light under
// the card. An app with an effect of its own (Omega's hex shield) draws that
// instead of the drifting colour and the wash, keeping only the pool of light.
//
// Each palette is its own layer, and switching cross-fades their opacity.
// That's cheap: the GPU blends layers it has already drawn. (Fading the
// colours themselves meant redrawing a huge blurred gradient every frame,
// which was slow enough to see.) The light pool moves by transform, also cheap.
import { AnimatePresence, motion } from 'motion/react'
import type { CSSProperties } from 'react'
import { useAmbient, type Ambient } from './ambient'
import styles from './AmbientField.module.css'
import { HexShieldRoom } from './HexShield'
import { Motes } from './Motes'

/** All drift layers share one clock, so a layer fading in is in step with the rest. */
const T0 = performance.now()
const DRIFT_PERIOD_MS = 52_000
const driftDelay = () => `-${Math.round((performance.now() - T0) % DRIFT_PERIOD_MS)}ms`

export function AmbientField() {
  const ambient = useAmbient()
  const key = ambient ? `${ambient.palette.join()}@${Math.round(ambient.spot.x)},${Math.round(ambient.spot.y)}` : null

  return (
    <div className={styles.field} aria-hidden>
      <AnimatePresence>
        {ambient && key && (
          <motion.div
            key={key}
            className={styles.lit}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.6, ease: 'easeOut' } }}
            exit={{ opacity: 0, transition: { duration: 0.9, ease: 'easeInOut' } }}
          >
            <LitRoom ambient={ambient} />
          </motion.div>
        )}
      </AnimatePresence>
      <HexShieldRoom />
      <Motes />
    </div>
  )
}

function LitRoom({ ambient }: { ambient: Ambient }) {
  const [a, b, c] = ambient.palette
  const colours = { '--a': a, '--b': b, '--c': c } as CSSProperties
  return (
    <div className={styles.room} style={colours}>
      {!ambient.effect && <div className={styles.drift} style={{ animationDelay: driftDelay() }} />}
      {!ambient.effect && <div className={styles.tint} />}
      <div
        className={styles.spill}
        style={{ transform: `translate(${ambient.spot.x}px, ${ambient.spot.y}px) translate(-50%, -50%)` }}
      />
    </div>
  )
}
