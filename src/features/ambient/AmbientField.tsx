// The room behind the board. At rest it is true black with a few motes
// drifting through. While a card is hovered or focused, the room comes alive
// in that app's palette: drifting colour, a wash, and a pool of light under
// the card. An app with an effect of its own (effects.ts) draws that
// instead of the drifting colour and the wash, keeping only the pool of light.
//
// Each palette is its own layer, and switching cross-fades their opacity.
// That's cheap: the GPU blends layers it has already drawn. (Fading the
// colours themselves meant redrawing a huge blurred gradient every frame,
// which was slow enough to see.) The light pool moves by transform, also cheap.
import { AnimatePresence, motion } from 'motion/react'
import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import { useAmbient, type Ambient } from './ambient'
import styles from './AmbientField.module.css'
import { Motes } from './Motes'
import { EffectRoom } from './RoomEffect'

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
      <EffectRoom />
      <Motes />
    </div>
  )
}

/*
 * The room's light is all soft blurs, so each part is drawn small, once, and
 * stretched. As CSS gradients the GPU kept every one at full size: over 100 MB
 * per palette in a 4K window, and more while they cross-fade, which pushed
 * parts of the cards out of its memory so they blinked out.
 */
type Draw = (ctx: CanvasRenderingContext2D, palette: Ambient['palette']) => void

function Soft({ w, h, draw, palette, className, style }: { w: number; h: number; draw: Draw; palette: Ambient['palette']; className: string; style?: CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, w, h)
    draw(ctx, palette)
  }, [w, h, draw, palette])
  return <canvas ref={ref} width={w} height={h} className={className} style={style} />
}

const fade = (colour: string, alpha: number) => `color-mix(in srgb, ${colour} ${alpha * 100}%, transparent)`

/** Light in an ellipse; the numbers are fractions of the picture. `at` gives its colour from the middle (0) to the rim (1). */
function glow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, at: (t: number) => string) {
  const { width, height } = ctx.canvas
  ctx.save()
  ctx.translate(x * width, y * height)
  ctx.scale(rx * width, ry * height)
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  for (let i = 0; i <= 20; i++) gradient.addColorStop(i / 20, at(i / 20))
  ctx.fillStyle = gradient
  ctx.fillRect(-1, -1, 2, 2)
  ctx.restore()
}

/** Three clouds of colour, the palette's first on top. */
const drawDrift: Draw = (ctx, [a, b, c]) => {
  // Eased to nothing, so the edge has no seam.
  const cloud = (colour: string) => (t: number) => {
    const left = Math.max(0, 1 - t / 0.75)
    return fade(colour, left * left * (3 - 2 * left))
  }
  glow(ctx, 0.5, 0.85, 0.45, 0.4, cloud(c))
  glow(ctx, 0.8, 0.3, 0.35, 0.4, cloud(b))
  glow(ctx, 0.2, 0.25, 0.4, 0.35, cloud(a))
}

/** The wash, five times as strong as it shows (.tint's opacity), so its faint steps stay smooth. */
const drawTint: Draw = (ctx, [a, , c]) => {
  glow(ctx, 0.5, 1, 1.2, 0.9, (t) => fade(a, Math.max(0, 1 - t / 0.7)))
  const down = ctx.createLinearGradient(0, 0, 0, ctx.canvas.height * 0.45)
  down.addColorStop(0, fade(c, 0.8))
  down.addColorStop(1, fade(c, 0))
  ctx.fillStyle = down
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
}

/** The pool of light: the first colour in the middle, the second toward the rim. */
const drawSpill: Draw = (ctx, [a, b]) =>
  glow(ctx, 0.5, 0.5, 0.5, 0.5, (t) =>
    t < 0.55 ? `color-mix(in srgb, ${fade(a, 0.7)} ${(1 - t / 0.55) * 100}%, ${fade(b, 0.22)})` : fade(b, (0.22 * (1 - t)) / 0.45),
  )

function LitRoom({ ambient }: { ambient: Ambient }) {
  const { palette } = ambient
  return (
    <div className={styles.room}>
      {!ambient.effect && <Soft w={320} h={180} draw={drawDrift} palette={palette} className={styles.drift} style={{ animationDelay: driftDelay() }} />}
      {!ambient.effect && <Soft w={160} h={180} draw={drawTint} palette={palette} className={styles.tint} />}
      <Soft
        w={216}
        h={102}
        draw={drawSpill}
        palette={palette}
        className={styles.spill}
        style={{ transform: `translate(${ambient.spot.x}px, ${ambient.spot.y}px) translate(-50%, -50%)` }}
      />
    </div>
  )
}
