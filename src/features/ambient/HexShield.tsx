// Notepad Omega's hex shield (the shader is in hexShader.ts), in two places:
//
// - HexShieldRoom, behind the board: while Omega's card is lit, the shield
//   powers up outward from the card, and dissolves cell by cell when the
//   card is left. When nothing asks for it, it draws nothing at all.
// - HexLaunch, over everything: launching Omega, the shield tessellates out
//   from the card until it covers the window, flares, and breaks up.
//
// Both run on their own clocks (clock.ts), stop while the window is hidden,
// and carry on from where they were when it comes back. Under reduced motion
// the room shows one still frame of the lit shield, and the launch falls back
// to LaunchBurst's tint.
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useAmbient, type Ambient } from './ambient'
import styles from './AmbientField.module.css'
import { createClock, reducedMotion } from './clock'
import {
  createGovernor,
  createHexRenderer,
  FRAME_MIN_MS,
  hexToRGB,
  renderScale,
  type HexFrame,
  type RGB,
} from './hexShader'

/** How fast the lighting wave leaves the card, CSS px per second. */
const ROOM_WAVE = 900
/** Where the room's shield has faded to nothing, CSS px from the card. */
const ROOM_REACH = 720
const FADE_IN_S = 0.25
/** Time for every cell to drop out once the card is left. */
const DISSOLVE_S = 0.7

const LAUNCH_WAVE = 2400
/** The flare once the shield covers the window, and the break-up after it. */
const LAUNCH_FLARE_S = 0.22
const LAUNCH_BREAK_S = 0.5

const palette3 = (p: Ambient['palette']) => p.map(hexToRGB) as [RGB, RGB, RGB]

export function HexShieldRoom() {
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
    const renderer = canvas && createHexRenderer(canvas)
    if (!canvas || !renderer) return

    const clock = createClock()
    const governor = createGovernor()
    let lit = false
    let litAt = 0
    let level = 0
    let box: HexFrame['box'] = { x: 0, y: 0, hw: 0, hh: 0 }
    let palette: HexFrame['palette'] = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ]
    let frame = 0
    let lastDraw = 0

    const size = () => renderer.resize(window.innerWidth, window.innerHeight, renderScale(governor.factor))
    const show = (on: boolean) => {
      canvas.style.visibility = on ? 'visible' : 'hidden'
    }
    const paint = (reveal: number) =>
      renderer.draw({ time: clock.now, box, reveal, reach: ROOM_REACH, level, flash: 0, palette })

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
      level = lit ? Math.min(1, level + step / FADE_IN_S) : Math.max(0, level - step / DISSOLVE_S)
      paint((clock.now - litAt) * ROOM_WAVE)
      if (!lit && level === 0) {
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
      const wanted = a?.effect === 'hexShield'
      if (a && wanted) {
        box = a.card
        palette = palette3(a.palette)
        // Lit afresh, the wave starts at the card; caught mid-dissolve, the
        // shield is already out there and just comes back.
        if (!lit) litAt = level > 0 ? clock.now - ROOM_REACH / ROOM_WAVE : clock.now
      }
      lit = wanted
      if (reducedMotion()) {
        halt()
        level = lit ? 1 : 0
        show(lit)
        if (lit) paint(1e5)
      } else if (lit || level > 0) {
        run()
      }
    }
    wakeRef.current = wake

    const onVisibility = () => (document.hidden ? halt() : wake())
    const onResize = () => {
      size()
      if (!frame && lit) paint(1e5)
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

  return <canvas ref={canvasRef} className={styles.shield} />
}

/**
 * Launching Omega. Calls onDone when the shield has broken up, or onFail at
 * once if WebGL isn't available (the caller shows its plain burst instead).
 */
export function HexLaunch({
  card,
  palette,
  onDone,
  onFail,
}: {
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
    const renderer = canvas && createHexRenderer(canvas)
    if (!canvas || !renderer) {
      failRef.current()
      return
    }

    const clock = createClock()
    const governor = createGovernor()
    const colours = palette3(palette)
    // From the card's edge to the window's farthest corner.
    const w = window.innerWidth
    const h = window.innerHeight
    const far = Math.hypot(Math.max(card.x, w - card.x) - card.hw, Math.max(card.y, h - card.y) - card.hh)
    const covered = far / LAUNCH_WAVE + 0.12
    const breakFrom = covered + LAUNCH_FLARE_S * 0.5

    const size = () => renderer.resize(w, h, renderScale(governor.factor))
    let frame = 0
    let lastDraw = 0
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick)
      if (now - lastDraw < FRAME_MIN_MS) return
      lastDraw = now
      const step = clock.tick(now)
      if (governor.frame(step)) size()
      const t = clock.now
      const flare = Math.max(0, 1 - Math.abs(t - covered) / LAUNCH_FLARE_S)
      const level = t < breakFrom ? 1 : Math.max(0, 1 - (t - breakFrom) / LAUNCH_BREAK_S)
      renderer.draw({
        time: t,
        box: card,
        reveal: t * LAUNCH_WAVE,
        reach: 1e6,
        level,
        flash: flare * flare * 0.9,
        palette: colours,
      })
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
    // One launch per mount: the card and palette are read once.
  }, [])

  return createPortal(<canvas ref={canvasRef} className={styles.launch} aria-hidden />, document.body)
}
