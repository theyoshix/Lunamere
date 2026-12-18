// A tile as a collectable card. Layers, back to front:
//   clip     backdrop art, foil, install fill, scanlines (clipped to the card)
//   frame    the inner border
//   edge     a holographic rim
//   figure   the cut-out character or emblem, which can break out above the card
//   face     number, status, name, tagline (or, on the back, the app's details)
//   glare    light that follows the pointer
// The card tilts toward the pointer and its layers sit at different depths,
// so they shift against each other. With reduced motion the card stays flat,
// but the foil and glare still follow the pointer: it looks alive while still.
// At rest, the figure breathes and a glint crosses the card now and then.
//
// The app's state shows on the card: installing fills it with the app's
// colour from the bottom up, finishing sets off a flash and a shockwave, and
// installed cards flip now and then to show their back.
import { motion, useAnimate, useMotionTemplate, useReducedMotionConfig, useTransform } from 'motion/react'
import { Check, Download, LoaderCircle, Rocket, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { AppStatus } from '@/features/apps/status'
import type { AppEntry } from './apps'
import styles from './Card.module.css'
import type { CardPointer } from './useCardPointer'

/** Seconds between flips to the back face, and how long the back stays up. */
const FLIP_EVERY_S = 14
const BACK_FOR_S = 5

export function Card({
  app,
  pointer,
  status,
  active,
  breakOut,
}: {
  app: AppEntry
  pointer: CardPointer
  status: AppStatus
  active: boolean
  /** Whether the figure may rise above the card: not when a card sits above. */
  breakOut: boolean
}) {
  const { rotateX, rotateY, x, y } = pointer
  const reduced = useReducedMotionConfig() ?? false

  // The light's position for the CSS layers: as a percentage, and as a pixel
  // offset from centre (for the glitter, which tiles in pixels).
  const px = useTransform(x, (v) => v * 100)
  const py = useTransform(y, (v) => v * 100)
  const dx = useTransform(x, (v) => (v - 0.5) * 60)
  const dy = useTransform(y, (v) => (v - 0.5) * 60)
  const angle = useTransform(x, (v) => v * 360)
  // Brighter the further the light is from the card's centre.
  const hyp = useTransform([x, y], ([a, b]: number[]) => Math.min(1, Math.hypot(a - 0.5, b - 0.5) * 2))

  const progress = status.kind === 'installing' ? status.progress : status.kind === 'notInstalled' ? 0 : 1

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
    // Staggers the idle breathing, glints and flips, so cards never move in step.
    '--seed': app.number,
    '--progress': progress,
  } as const

  const [scope, animate] = useAnimate<HTMLDivElement>()
  const flipper = useRef<HTMLDivElement>(null)
  const [face, setFace] = useState<'front' | 'back'>('front')
  const [burst, setBurst] = useState(0)

  // Finishing an install: the card pops, light sweeps across it, and a ring
  // spreads out from it.
  const previous = useRef(status.kind)
  useEffect(() => {
    const was = previous.current
    previous.current = status.kind
    if (was === 'installing' && status.kind === 'installed') {
      setBurst((n) => n + 1)
      if (!reduced) void animate(scope.current, { scale: [1, 1.07, 1] }, { duration: 0.7, ease: [0.2, 0.9, 0.3, 1.3] })
    }
  }, [status.kind, reduced, animate, scope])

  // Live tile: installed and running cards turn over now and then to show
  // their back, but never while you're pointing at them.
  const canFlip = !reduced && (status.kind === 'installed' || status.kind === 'running')
  const activeRef = useRef(active)
  activeRef.current = active
  useEffect(() => {
    if (!canFlip) {
      setFace('front')
      return
    }
    let cancelled = false
    let timer = 0
    const turn = async (to: 'front' | 'back') => {
      const el = flipper.current
      if (!el || cancelled) return
      await animate(el, { rotateY: 90 }, { duration: 0.22, ease: 'easeIn' })
      if (cancelled) return
      setFace(to)
      await animate(el, { rotateY: [-90, 0] }, { duration: 0.34, ease: [0.2, 0.9, 0.3, 1.15] })
    }
    const cycle = (delayS: number) => {
      timer = window.setTimeout(async () => {
        if (cancelled) return
        if (activeRef.current || document.hidden) return cycle(3)
        await turn('back')
        timer = window.setTimeout(async () => {
          await turn('front')
          cycle(FLIP_EVERY_S)
        }, BACK_FOR_S * 1000)
      }, delayS * 1000)
    }
    // The first flip comes a while after installing, staggered by card.
    cycle(6 + (app.number % 5) * 2.7)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      if (flipper.current) flipper.current.style.transform = ''
    }
  }, [canFlip, animate, app.number])

  const { figure } = app.art
  const back = face === 'back'

  return (
    <motion.div ref={scope} className={styles.card} style={style as never} data-state={status.kind}>
      <div ref={flipper} className={styles.flipper}>
        <div className={styles.clip}>
          <div className={styles.backdrop} style={{ background: app.art.backdrop }} data-back={back || undefined} />
          <div className={styles.foil} data-foil={app.art.foil} />
          {status.kind === 'installing' && <InstallFill />}
          {status.kind === 'uninstalling' && <InstallFill draining />}
          <div className={styles.scan} />
          <div className={styles.glint} />
          {burst > 0 && <div key={burst} className={styles.flash} />}
        </div>
        <div className={styles.frame} />
        <div className={styles.edge} />

        {figure && !back && (
          <div className={styles.figureClip} data-pose={figure.pose} data-contained={breakOut ? undefined : true}>
            <img className={styles.figure} src={figure.src} alt="" draggable={false} />
          </div>
        )}

        {back ? <BackFace app={app} status={status} /> : <FrontFace app={app} status={status} hasFigure={!!figure} />}

        <div className={styles.glare} />
      </div>
      {burst > 0 && <div key={burst} className={styles.ring} aria-hidden />}
    </motion.div>
  )
}

function FrontFace({ app, status, hasFigure }: { app: AppEntry; status: AppStatus; hasFigure: boolean }) {
  return (
    // A size container: everything inside scales with the card.
    <div className={styles.face} data-has-figure={hasFigure || undefined}>
      <div className={styles.top}>
        <span className={styles.number}>Nº {String(app.number).padStart(2, '0')}</span>
        <StatusPill status={status} />
      </div>
      <div className={styles.meta}>
        <span className={styles.name} data-text={app.name}>
          {app.name}
        </span>
        <span className={styles.tagline}>{app.tagline}</span>
      </div>
    </div>
  )
}

function StatusPill({ status }: { status: AppStatus }) {
  let icon: ReactNode
  let label: string
  switch (status.kind) {
    case 'notInstalled':
      icon = <Download className={styles.statusIcon} />
      label = 'Not installed'
      break
    case 'installing':
      icon = <LoaderCircle className={`${styles.statusIcon} ${styles.spin}`} />
      label =
        status.phase === 'downloading'
          ? `Downloading ${Math.floor(status.progress * 100)}%`
          : status.phase === 'verifying'
            ? 'Verifying'
            : 'Installing'
      break
    case 'installed':
      icon = <Check className={styles.statusIcon} />
      label = `v${status.version}`
      break
    case 'launching':
      icon = <Rocket className={styles.statusIcon} />
      label = 'Launching'
      break
    case 'running':
      icon = <span className={styles.liveDot} />
      label = 'Running'
      break
    case 'uninstalling':
      icon = <Trash2 className={styles.statusIcon} />
      label = 'Uninstalling'
      break
  }
  return (
    <span className={styles.status} data-state={status.kind}>
      {icon}
      <span className={styles.statusLabel}>{label}</span>
    </span>
  )
}

/**
 * The rising tide of the app's colour, with a moving wave on top. Draining
 * (uninstalling), it starts full and sinks: the uninstaller reports no
 * progress, so it sinks at a steady pace and never quite empties.
 */
function InstallFill({ draining = false }: { draining?: boolean }) {
  const wave = 'M0 10 Q 25 0 50 10 T 100 10 T 150 10 T 200 10 V 20 H 0 Z'
  return (
    <div className={styles.fill} data-draining={draining || undefined}>
      <svg className={styles.wave} viewBox="0 0 200 20" preserveAspectRatio="none" aria-hidden>
        <path d={wave} />
      </svg>
      <svg className={`${styles.wave} ${styles.waveBack}`} viewBox="0 0 200 20" preserveAspectRatio="none" aria-hidden>
        <path d={wave} />
      </svg>
    </div>
  )
}

function BackFace({ app, status }: { app: AppEntry; status: AppStatus }) {
  const version = 'version' in status ? status.version : ''
  const opened =
    status.kind === 'running' ? 'Open right now' : status.kind === 'installed' ? lastOpenedText(status.lastOpened) : ''
  return (
    <div className={`${styles.face} ${styles.backFace}`}>
      <span className={styles.watermark} aria-hidden>
        {String(app.number).padStart(2, '0')}
      </span>
      <div className={styles.backBody}>
        <span className={styles.backName}>{app.name}</span>
        <dl className={styles.details}>
          <dt>Version</dt>
          <dd>{version}</dd>
          <dt>Last opened</dt>
          <dd>{opened}</dd>
        </dl>
        <span className={styles.backHint}>{status.kind === 'running' ? 'Click to switch to it' : 'Click to launch'}</span>
      </div>
    </div>
  )
}

function lastOpenedText(at: number | null): string {
  if (at === null) return 'Never'
  const minutes = Math.round((Date.now() - at) / 60_000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  return `${Math.round(hours / 24)} d ago`
}
