// Motes drifting up through the room, tinted by its colours: the skin's at
// rest, the hovered app's while one is lit. Motes near the lit card glow
// brighter, as if they pass through its light.
//
// One canvas, no per-mote elements. It stops drawing while the window is
// hidden, and under reduced motion it draws one still frame instead
// (repainted when the room's colour changes). Its sway and twinkle run on
// the room's own clock, so after alt-tabbing they carry on where they were.
//
// While Omega's hex shield is up they turn into small spinning hexes, sparks
// coming off the shield.
import { useEffect, useRef } from 'react'
import { useAmbient, type Ambient } from './ambient'
import styles from './AmbientField.module.css'
import { createClock, reducedMotion } from './clock'

/** Motes per megapixel of window, capped. */
const DENSITY = 70
const MAX_MOTES = 140
/** Seconds for a mote's colour to mostly catch up with the room. */
const COLOUR_EASE_S = 0.35
/** Seconds to change shape between dots and hex sparks. */
const SHAPE_EASE_S = 0.25

type RGB = [number, number, number]

interface Mote {
  x: number
  y: number
  r: number
  speed: number
  swayAmp: number
  swayFreq: number
  phase: number
  twinkle: number
  /** Which of the room's three colours this mote takes. */
  hue: 0 | 1 | 2
}

export function Motes() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const ambient = useAmbient()
  const ambientRef = useRef<Ambient | null>(ambient)
  const repaintRef = useRef<() => void>(() => {})

  useEffect(() => {
    ambientRef.current = ambient
    repaintRef.current()
  }, [ambient])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    // Normalise any CSS colour to RGB by letting the canvas parse it.
    const toRGB = (css: string): RGB => {
      ctx.fillStyle = '#000'
      ctx.fillStyle = css.trim()
      const v = ctx.fillStyle
      if (v.startsWith('#')) return [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)) as RGB
      const m = v.match(/[\d.]+/g)
      return m ? [Number(m[0]), Number(m[1]), Number(m[2])] : [255, 255, 255]
    }
    const skin = (): [RGB, RGB, RGB] => {
      const cs = getComputedStyle(document.documentElement)
      return [toRGB(cs.getPropertyValue('--bg-field-a')), toRGB(cs.getPropertyValue('--bg-field-b')), toRGB(cs.getPropertyValue('--bg-field-c'))]
    }
    const target = (): [RGB, RGB, RGB] => {
      const a = ambientRef.current
      return a ? [toRGB(a.palette[0]), toRGB(a.palette[1]), toRGB(a.palette[2])] : skin()
    }
    let colours = target()
    const hexWanted = () => (ambientRef.current?.effect === 'hexShield' ? 1 : 0)
    /** 0: round motes. 1: hex sparks. */
    let hexness = hexWanted()
    const clock = createClock()

    let width = 0
    let height = 0
    let motes: Mote[] = []
    const spawn = (anywhere: boolean): Mote => ({
      x: Math.random() * width,
      y: anywhere ? Math.random() * height : height + 10,
      r: 0.6 + Math.random() ** 2 * 1.9,
      speed: 6 + Math.random() * 16,
      swayAmp: 6 + Math.random() * 18,
      swayFreq: 0.15 + Math.random() * 0.35,
      phase: Math.random() * Math.PI * 2,
      twinkle: 0.6 + Math.random() * 1.6,
      hue: Math.floor(Math.random() * 3) as Mote['hue'],
    })
    const resize = () => {
      const dpr = window.devicePixelRatio || 1
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const count = Math.min(MAX_MOTES, Math.round(((width * height) / 1e6) * DENSITY))
      while (motes.length < count) motes.push(spawn(true))
      motes.length = count
    }

    const hexagon = (x: number, y: number, r: number, turn: number) => {
      ctx.beginPath()
      for (let i = 0; i < 6; i++) {
        const a = turn + (i * Math.PI) / 3
        ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
      }
      ctx.closePath()
    }

    const draw = (t: number) => {
      ctx.clearRect(0, 0, width, height)
      const spot = ambientRef.current?.spot
      for (const m of motes) {
        const sx = m.x + Math.sin(t * m.swayFreq + m.phase) * m.swayAmp
        // Twinkle, and brighten in the lit card's light.
        let alpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * m.twinkle + m.phase))
        if (spot) {
          const d = Math.hypot(sx - spot.x, m.y - spot.y)
          alpha += 0.5 * Math.max(0, 1 - d / 420)
        }
        const [r, g, b] = colours[m.hue]
        ctx.fillStyle = `rgb(${r | 0} ${g | 0} ${b | 0} / ${Math.min(1, alpha) * 0.22})`
        ctx.beginPath()
        ctx.arc(sx, m.y, m.r * 3.2, 0, Math.PI * 2)
        ctx.fill()
        const core = `rgb(${Math.min(255, r + 90) | 0} ${Math.min(255, g + 90) | 0} ${Math.min(255, b + 90) | 0} / `
        if (hexness < 1) {
          ctx.fillStyle = `${core}${Math.min(1, alpha) * (1 - hexness)})`
          ctx.beginPath()
          ctx.arc(sx, m.y, m.r, 0, Math.PI * 2)
          ctx.fill()
        }
        if (hexness > 0) {
          // An outline, spinning, with the odd bright flicker.
          const flicker = Math.sin(t * 9 * m.twinkle + m.phase * 7) > 0.92 ? 1.6 : 1
          ctx.strokeStyle = `${core}${Math.min(1, alpha * flicker) * hexness})`
          ctx.lineWidth = 1
          hexagon(sx, m.y, m.r * 2.2 + 0.8, m.phase + t * m.swayFreq * 2)
          ctx.stroke()
        }
      }
    }

    let frame = 0
    const tick = (now: number) => {
      const dt = clock.tick(now)
      const want = target()
      const k = 1 - Math.exp(-dt / COLOUR_EASE_S)
      colours = colours.map((c, i) => c.map((v, j) => v + (want[i][j] - v) * k)) as typeof colours
      hexness += (hexWanted() - hexness) * (1 - Math.exp(-dt / SHAPE_EASE_S))
      if (Math.abs(hexWanted() - hexness) < 0.01) hexness = hexWanted()
      for (const m of motes) {
        m.y -= m.speed * dt
        if (m.y < -10) Object.assign(m, spawn(false))
      }
      draw(clock.now)
      frame = requestAnimationFrame(tick)
    }

    // Run, or paint one still frame, depending on motion and visibility.
    const start = () => {
      cancelAnimationFrame(frame)
      frame = 0
      clock.pause()
      if (reducedMotion()) {
        colours = target()
        hexness = hexWanted()
        draw(clock.now)
      } else if (!document.hidden) {
        frame = requestAnimationFrame(tick)
      }
    }
    repaintRef.current = () => {
      if (!frame) {
        colours = target()
        hexness = hexWanted()
        draw(clock.now)
      }
    }

    resize()
    start()
    const onResize = () => {
      resize()
      if (!frame) draw(clock.now)
    }
    window.addEventListener('resize', onResize)
    document.addEventListener('visibilitychange', start)
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    media.addEventListener('change', start)
    const observer = new MutationObserver(start)
    observer.observe(document.documentElement, { attributeFilter: ['data-motion'] })

    return () => {
      cancelAnimationFrame(frame)
      repaintRef.current = () => {}
      window.removeEventListener('resize', onResize)
      document.removeEventListener('visibilitychange', start)
      media.removeEventListener('change', start)
      observer.disconnect()
    }
  }, [])

  return <canvas ref={canvasRef} className={styles.motes} />
}
