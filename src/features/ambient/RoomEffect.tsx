// The apps' own effects (effects.ts), in two places:
//
// - EffectRoom, behind the board: while a card with an effect is lit, its
//   effect spreads from the card, and goes out in its own way when the card
//   is left. Moving between two such cards, one goes out as the other comes
//   in. When nothing asks for an effect, it draws nothing at all.
// - EffectLaunch, over everything: launching an app with an effect.
//
// Both run on their own clocks (clock.ts), stop while the window is hidden,
// and carry on from where they were when it comes back. Under reduced motion
// the room shows one still frame of the lit effect, and the launch falls back
// to LaunchBurst's tint.
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useAmbient, type Ambient, type RoomEffect } from './ambient'
import styles from './AmbientField.module.css'
import { createClock, reducedMotion } from './clock'
import { EFFECTS, FRAGMENTS } from './effects'
import {
  createFieldRenderer,
  createGovernor,
  FRAME_MIN_MS,
  hexToRGB,
  renderScale,
  type FieldFrame,
  type RGB,
} from './fieldShader'

const palette3 = (p: Ambient['palette']) => p.map(hexToRGB) as [RGB, RGB, RGB]

interface Layer {
  lit: boolean
  litAt: number
  level: number
  box: FieldFrame['box']
  palette: FieldFrame['palette']
}

export function EffectRoom() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const ambient = useAmbient()
  const ambientRef = useRef(ambient)
  const wakeRef = useRef(() => {})

  useEffect(() => {
    ambientRef.current = ambient
    wakeRef.current()
  }, [ambient])

  useEffect(() => {
    const canvas = canvasRef.current
    const renderer = canvas && createFieldRenderer(canvas, FRAGMENTS)
    if (!canvas || !renderer) return

    const clock = createClock()
    const governor = createGovernor()
    const layers = new Map<RoomEffect, Layer>()
    for (const effect of Object.keys(EFFECTS) as RoomEffect[]) {
      layers.set(effect, {
        lit: false,
        litAt: 0,
        level: 0,
        box: { x: 0, y: 0, hw: 0, hh: 0 },
        palette: [
          [0, 0, 0],
          [0, 0, 0],
          [0, 0, 0],
        ],
      })
    }
    let frame = 0
    let lastDraw = 0

    const size = () => renderer.resize(window.innerWidth, window.innerHeight, renderScale(governor.factor))
    const show = (on: boolean) => {
      canvas.style.visibility = on ? 'visible' : 'hidden'
    }
    /** Draw every layer that shows; returns whether any did. */
    const paint = (still: boolean) => {
      renderer.clear()
      let any = false
      for (const [effect, l] of layers) {
        if (l.level <= 0) continue
        any = true
        const { room } = EFFECTS[effect]
        renderer.draw(effect, {
          time: clock.now,
          box: l.box,
          reveal: still ? 1e5 : (clock.now - l.litAt) * room.wave,
          reach: room.reach,
          level: l.level,
          flash: 0,
          palette: l.palette,
        })
      }
      return any
    }

    const halt = () => {
      cancelAnimationFrame(frame)
      frame = 0
      clock.pause()
    }
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick)
      if (now - lastDraw < FRAME_MIN_MS) return
      lastDraw = now
      const step = clock.tick(now)
      if (governor.frame(step)) size()
      for (const [effect, l] of layers) {
        const { room } = EFFECTS[effect]
        l.level = l.lit ? Math.min(1, l.level + step / room.fadeInS) : Math.max(0, l.level - step / room.fadeOutS)
      }
      if (!paint(false) && ![...layers.values()].some((l) => l.lit)) {
        halt()
        show(false)
      }
    }
    const run = () => {
      if (frame || document.hidden) return
      show(true)
      frame = requestAnimationFrame(tick)
    }

    const wake = () => {
      const a = ambientRef.current
      for (const [effect, l] of layers) {
        const wanted = a?.effect === effect
        if (a && wanted) {
          l.box = a.card
          l.palette = palette3(a.palette)
          // Lit afresh, it spreads from the card; caught going out, it's
          // already out there and just comes back.
          if (!l.lit) l.litAt = l.level > 0 ? clock.now - EFFECTS[effect].room.reach / EFFECTS[effect].room.wave : clock.now
        }
        l.lit = wanted
      }
      if (reducedMotion()) {
        halt()
        for (const l of layers.values()) l.level = l.lit ? 1 : 0
        show(paint(true))
      } else if ([...layers.values()].some((l) => l.lit || l.level > 0)) {
        run()
      }
    }
    wakeRef.current = wake

    const onVisibility = () => (document.hidden ? halt() : wake())
    const onResize = () => {
      size()
      if (!frame) paint(true)
    }

    size()
    show(false)
    wake()
    window.addEventListener('resize', onResize)
    document.addEventListener('visibilitychange', onVisibility)
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    media.addEventListener('change', wake)
    const observer = new MutationObserver(wake)
    observer.observe(document.documentElement, { attributeFilter: ['data-motion'] })

    return () => {
      halt()
      wakeRef.current = () => {}
      window.removeEventListener('resize', onResize)
      document.removeEventListener('visibilitychange', onVisibility)
      media.removeEventListener('change', wake)
      observer.disconnect()
      renderer.dispose()
    }
  }, [])

  return <canvas ref={canvasRef} className={styles.effect} />
}

/**
 * Launching an app with an effect. Calls onDone when it has played out, or
 * onFail at once if WebGL isn't available (the caller shows its plain burst
 * instead).
 */
export function EffectLaunch({
  effect,
  card,
  palette,
  onDone,
  onFail,
}: {
  effect: RoomEffect
  card: Ambient['card']
  palette: Ambient['palette']
  onDone: () => void
  onFail: () => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const doneRef = useRef(onDone)
  const failRef = useRef(onFail)
  doneRef.current = onDone
  failRef.current = onFail

  useEffect(() => {
    const canvas = canvasRef.current
    const renderer = canvas && createFieldRenderer(canvas, FRAGMENTS)
    if (!canvas || !renderer) {
      failRef.current()
      return
    }

    const clock = createClock()
    const governor = createGovernor()
    const colours = palette3(palette)
    const spec = EFFECTS[effect]
    // From the card's edge to the window's farthest corner.
    const w = window.innerWidth
    const h = window.innerHeight
    const far = Math.hypot(Math.max(card.x, w - card.x) - card.hw, Math.max(card.y, h - card.y) - card.hh)

    const size = () => renderer.resize(w, h, renderScale(governor.factor))
    let frame = 0
    let lastDraw = 0
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick)
      if (now - lastDraw < FRAME_MIN_MS) return
      lastDraw = now
      const step = clock.tick(now)
      if (governor.frame(step)) size()
      const { reveal, level, flash } = spec.launch(clock.now, far)
      renderer.clear()
      renderer.draw(effect, { time: clock.now, box: card, reveal, reach: 1e6, level, flash, palette: colours })
      if (level === 0) {
        cancelAnimationFrame(frame)
        frame = 0
        doneRef.current()
      }
    }
    const onVisibility = () => {
      cancelAnimationFrame(frame)
      frame = 0
      clock.pause()
      if (!document.hidden) frame = requestAnimationFrame(tick)
    }

    size()
    frame = requestAnimationFrame(tick)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange', onVisibility)
      renderer.dispose()
    }
  }, [])

  return createPortal(<canvas ref={canvasRef} className={styles.launch} aria-hidden />, document.body)
}
