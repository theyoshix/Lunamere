// What hangs in front on the Vis Anima cards. One pond, three views of it:
//   PondWithBoth   the family's card: Lunaris at the edge, painted, and her
//                  pixel self in the water, looking back up at her
//   PondRig        Vis Anima: the same place, with her rig drawn over her
//   PondGlass      the Animation Studio: under the water, where its Glass view
//                  shows a frame, the painting made from it, and its dots
//
// She dips her feet by turns, and rings leave each ankle as it goes in. The
// feet are cut from the painting and turn under the cuffs; the rig's ankles
// are where they turn. The pixel pictures are her real frames from the
// Studio, not a filter over the painting.
//
// Everything of hers is placed on her picture's own 815 x 1080, in a box that
// is sized as the picture is (Card.module.css, pose 'scene').
import { useEffect, useRef, type CSSProperties } from 'react'
import { createClock, reducedMotion } from '@/features/ambient/clock'
import styles from './PondScene.module.css'

const VA = '/tiles/vis-anima'
const STUDIO = '/tiles/vis-anima-animation-studio'
const [W, H] = [815, 1080]

/** Seconds between one dip of a foot and its next. PondScene.module.css has the motion. */
const CYCLE = 8
/** box: where the cut-out sits. ankle: what it turns on. water: where it meets the surface. dip: when it goes in. */
const FEET = {
  far: { src: `${VA}/foot-far.webp`, box: [29, 814, 187, 991], ankle: [162, 850], toes: [60, 966], water: [122, 926], dip: 2.2 },
  near: { src: `${VA}/foot-near.webp`, box: [166, 872, 312, 1057], ankle: [288, 905], toes: [204, 1036], water: [264, 950], dip: 5.9 },
} as const
type FootName = keyof typeof FEET
const BOTH: FootName[] = ['far', 'near']

type Point = readonly [number, number]
const ARM: Point[] = [[322, 384], [262, 470], [148, 541], [72, 571], [22, 578]]
const NEAR_ARM: Point[] = [[516, 352], [572, 500], [622, 648], [676, 682]]
const SPINE: Point[] = [[392, 318], [404, 430], [446, 590]]
const FAR_LEG: Point[] = [[446, 590], [246, 632], FEET.far.ankle]
const NEAR_LEG: Point[] = [[446, 590], [344, 664], FEET.near.ankle]
const TAIL: Point[] = [[634, 560], [684, 490], [672, 406], [660, 330], [690, 274], [738, 272]]
/** Around her head, never across her face. */
const HEAD: Point[] = [[322, 384], [262, 300], [240, 150], [219, 62], [306, 62], [415, 14], [462, 140], [486, 250], [516, 352]]
const SHOULDERS: Point[] = [[322, 384], [392, 318], [516, 352]]
const WHOLE = [HEAD, SPINE, ARM, NEAR_ARM, FAR_LEG, NEAR_LEG, TAIL, SHOULDERS]

const pct = (n: number, of: number) => `${((n / of) * 100).toFixed(3)}%`
const boxStyle = ([x0, y0, x1, y1]: readonly [number, number, number, number]): CSSProperties => ({
  left: pct(x0, W),
  top: pct(y0, H),
  width: pct(x1 - x0, W),
  height: pct(y1 - y0, H),
})

function Bones({ bones }: { bones: Point[][] }) {
  const d = bones.map((points) => 'M' + points.map((p) => p.join(' ')).join('L')).join('')
  const joints = new Map(bones.flat().map((p) => [p.join(), p]))
  return (
    <>
      <path className={styles.line} d={d} data-glow />
      <path className={styles.line} d={d} />
      {[...joints.values()].map(([x, y]) => (
        <circle key={`${x},${y}`} className={styles.joint} cx={x} cy={y} r="7" />
      ))}
    </>
  )
}

function Foot({ name, rigged }: { name: FootName; rigged: boolean }) {
  const { src, box, ankle, toes } = FEET[name]
  const [x0, y0, x1, y1] = box
  return (
    <div
      className={styles.foot}
      data-foot={name}
      style={{ ...boxStyle(box), transformOrigin: `${pct(ankle[0] - x0, x1 - x0)} ${pct(ankle[1] - y0, y1 - y0)}` }}
    >
      <img src={src} alt="" draggable={false} />
      {rigged && (
        <svg viewBox={`${x0} ${y0} ${x1 - x0} ${y1 - y0}`}>
          <Bones bones={[[ankle, toes]]} />
        </svg>
      )}
    </div>
  )
}

/**
 * The rings around her ankles. Drawn twice: whole, behind her feet, and their
 * near halves again in front, so each ring goes round the ankle.
 */
function Rings({ near }: { near?: boolean }) {
  return BOTH.map((name) => {
    const { water, dip } = FEET[name]
    return (
      <div key={name} className={styles.rings} data-near={near || undefined} style={{ left: pct(water[0], W), top: pct(water[1], H) }}>
        {[0, 1, 2].map((i) => (
          <span key={i} className={styles.ring} style={{ '--i': i, '--at': `${(dip + i * 0.42 - CYCLE).toFixed(2)}s` } as CSSProperties} />
        ))}
      </div>
    )
  })
}

/** All of hers that isn't the painting itself. `contained`: there's a card above this one (Card.tsx, breakOut). */
function Her({ bones, rigged = false, contained }: { bones: Point[][]; rigged?: boolean; contained: boolean }) {
  return (
    <div className={styles.her} data-contained={contained || undefined}>
      <Rings />
      <div className={styles.breath}>
        {BOTH.map((name) => (
          <Foot key={name} name={name} rigged={rigged} />
        ))}
        <img className={styles.cuffs} style={boxStyle([136, 804, 315, 911])} src={`${VA}/cuffs.webp`} alt="" draggable={false} />
        <svg className={styles.rig} viewBox={`0 0 ${W} ${H}`}>
          <Bones bones={bones} />
        </svg>
      </div>
      <div className={styles.shallows} />
      <Rings near />
      <img className={styles.wisp} src={`${VA}/spirit.svg`} alt="" draggable={false} />
    </div>
  )
}

export function PondRig({ contained }: { contained: boolean }) {
  return (
    <div className={styles.scene}>
      <Her bones={WHOLE} rigged contained={contained} />
    </div>
  )
}

export function PondWithBoth({ contained }: { contained: boolean }) {
  return (
    <div className={styles.scene}>
      <Reflection />
      <Her bones={[ARM]} contained={contained} />
    </div>
  )
}

/** The sprite's size, and room at its sides for the water to push it about. */
const SPRITE = { w: 138, h: 158, pad: 6 }
const RIPPLE_FPS = 14

/**
 * Her pixel self, seen through moving water: each row of her pixels is pushed
 * aside by whole pixels, more when the rings from a dip pass over her.
 */
function Reflection() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    const { w, h, pad } = SPRITE
    const sprite = new Image()
    const clock = createClock()
    let frame = 0
    let drawn = -1

    const draw = (t: number) => {
      ctx.globalCompositeOperation = 'source-over'
      ctx.clearRect(0, 0, w + pad * 2, h)
      // How long since a foot last went in, and how stirred that leaves it here.
      const since = Math.min(...BOTH.map((name) => (((t - FEET[name].dip - 0.5) % CYCLE) + CYCLE) % CYCLE))
      const stir = 0.9 + 2.6 * Math.exp(-since * 1.1) * Math.min(1, since * 4)
      for (let y = 0; y < h; y++) {
        const push = Math.round(stir * Math.sin(y * 0.21 - t * 2.3) * (0.6 + 0.4 * Math.sin(y * 0.063 + t * 0.9)))
        ctx.drawImage(sprite, 0, y, w, 1, pad + push, y, w, 1)
      }
      // The water's colour over her, deeper further down, and its light in bands.
      ctx.globalCompositeOperation = 'source-atop'
      const water = ctx.createLinearGradient(0, 0, 0, h * 0.7)
      water.addColorStop(0, 'rgb(96 176 255 / 0.08)')
      water.addColorStop(1, 'rgb(50 80 210 / 0.42)')
      ctx.fillStyle = water
      ctx.fillRect(0, 0, w + pad * 2, h)
      ctx.fillStyle = 'rgb(200 244 255 / 0.15)'
      for (let y = 0; y < h; y++) {
        if (Math.sin(y * 0.33 - t * 1.5 + Math.sin(y * 0.09 + t * 0.6) * 2) > 0.94) ctx.fillRect(0, y, w + pad * 2, 1)
      }
    }
    const stop = () => {
      cancelAnimationFrame(frame)
      frame = 0
      clock.pause()
    }
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick)
      clock.tick(now)
      const step = Math.floor(clock.now * RIPPLE_FPS)
      if (step === drawn) return
      drawn = step
      draw(clock.now)
    }
    const start = () => {
      stop()
      if (document.hidden || !sprite.complete) return
      if (reducedMotion()) draw(0)
      else frame = requestAnimationFrame(tick)
    }

    sprite.onload = start
    sprite.src = `${STUDIO}/dots.webp`
    document.addEventListener('visibilitychange', start)
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    media.addEventListener('change', start)
    const observer = new MutationObserver(start)
    observer.observe(document.documentElement, { attributeFilter: ['data-motion'] })
    return () => {
      sprite.onload = null
      stop()
      document.removeEventListener('visibilitychange', start)
      media.removeEventListener('change', start)
      observer.disconnect()
    }
  }, [])

  return (
    <div className={styles.under}>
      <canvas ref={ref} className={styles.reflection} width={SPRITE.w + SPRITE.pad * 2} height={SPRITE.h} />
    </div>
  )
}

const PANES = [
  { pane: 'frame', label: 'Frame', dots: true },
  { pane: 'painting', label: 'Painting', dots: false },
  { pane: 'dots', label: 'Dots', dots: true },
]

export function PondGlass() {
  return (
    <div className={styles.scene}>
      <div className={styles.steps}>
        {[0, 1, 2].map((i) => (
          <img key={i} data-step={i} src={`${STUDIO}/spirit.webp`} alt="" draggable={false} />
        ))}
      </div>
      <div className={styles.panes}>
        {PANES.map(({ pane, label, dots }, i) => (
          <div key={pane} className={styles.pane} data-pane={pane} style={{ '--i': i } as CSSProperties}>
            <img className={dots ? styles.dots : undefined} src={`${STUDIO}/${pane}.webp`} alt="" draggable={false} />
            <span className={styles.label}>{label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
