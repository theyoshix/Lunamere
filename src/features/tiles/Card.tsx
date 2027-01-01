// A tile as a collectable card. Layers, back to front:
//   base     backdrop art, foil, install fill, scanlines (clipped to the card),
//            with the inner border and the holographic rim on top
//   figure   the cut-out character or emblem, which can break out above the card
//   front    what hangs in front of the figure: Tenelux's screens, Inkwell's ink,
//            the Vis Anima cards' water and glass
//   face     status, name, tagline (or, on the back, the app's details), under
//            light that follows the pointer
// The GPU keeps each of these as a picture the size of the card, and at 4K
// that adds up: past its limit, parts of cards blink out as they move. A
// translateZ or will-change on something here makes one more of them.
//
// The card tilts toward the pointer as one piece. With reduced motion it stays
// flat, but the foil and glare still follow the pointer: it looks alive while still.
// At rest, the figure breathes and a glint crosses the card now and then.
//
// The app's state shows on the card: installing fills it with the app's
// colour from the bottom up, and finishing sets off a flash and a shockwave.
//
// The card turns over only when there's something to say: once after an
// install ("Just installed"), once when the app has updated itself since you
// last saw it ("Updated"), and when you ask for its Details.
import { motion, useAnimate, useMotionTemplate, useReducedMotionConfig, useTransform } from 'motion/react'
import { ArrowUp, Check, Clock, Download, LoaderCircle, Rocket, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { markSeen, seenVersion } from '@/features/apps/seenVersions'
import { updateOf, versionOf, type AppStatus, type InstallPhase } from '@/features/apps/status'
import type { CardLook } from './apps'
import styles from './Card.module.css'
import { hasEgg, rollEgg } from './eggs'
import { FairyLights, RisingInk } from './InkwellScene'
import { PondGlass, PondRig, PondWithBoth } from './PondScene'
import { TeneluxScreens } from './TeneluxScreens'
import type { CardPointer } from './useCardPointer'

/** What the back of the card shows. */
type BackView =
  | { kind: 'details' }
  | { kind: 'installed'; version: string }
  | { kind: 'updated'; from: string; to: string }

/** How long news stays on the back before the card turns home. */
const NEWS_FOR_S = 5
/** After an install, the flash and the ring play out before the card turns. */
const NEWS_AFTER_INSTALL_S = 1.4
const DETAILS: BackView = { kind: 'details' }
const viewKey = (v: BackView | null) => (v ? JSON.stringify(v) : 'front')

export function Card({
  app,
  pointer,
  status,
  details,
  breakOut,
  pills,
}: {
  app: CardLook
  pointer: CardPointer
  status: AppStatus
  /** Show the back with the app's details, until this goes false. */
  details: boolean
  /** Whether there's open space above the card. With a card above, a figure has only the gap between them. */
  breakOut: boolean
  /** In place of the app's own status: a family's apps, or "coming soon". */
  pills?: ReactNode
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

  const progress = status.kind === 'installing' || status.kind === 'updating' ? status.progress : status.kind === 'notInstalled' ? 0 : 1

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
  /** What the back is showing, or null while the front is up. */
  const [shown, setShown] = useState<BackView | null>(null)
  const shownKey = useRef('front')
  /** Which picture the front has: swapped, maybe, while the back is up (apps.ts, `egg`). */
  const [egg, setEgg] = useState(() => hasEgg(app.id))
  const [news, setNews] = useState<BackView | null>(null)
  const newsTimer = useRef(0)
  useEffect(() => () => window.clearTimeout(newsTimer.current), [])
  const [burst, setBurst] = useState(0)

  // Finishing an install: the card pops, light sweeps across it, and a ring
  // spreads out from it.
  const previous = useRef(status)
  useEffect(() => {
    const was = previous.current.kind
    const before = versionOf(previous.current)
    previous.current = status
    const pop = () => {
      setBurst((n) => n + 1)
      if (!reduced) void animate(scope.current, { scale: [1, 1.07, 1] }, { duration: 0.7, ease: [0.2, 0.9, 0.3, 1.3] })
    }
    // An update: the next effect turns the card to say which version it is now.
    if (was === 'updating' && status.kind === 'installed' && status.version !== before) pop()
    if (was === 'installing' && status.kind === 'installed') {
      const version = status.version
      markSeen(app.id, version)
      window.clearTimeout(newsTimer.current)
      newsTimer.current = window.setTimeout(() => setNews({ kind: 'installed', version }), NEWS_AFTER_INSTALL_S * 1000)
      pop()
    }
  }, [status, reduced, animate, scope, app.id])

  // An app that updated itself since you last saw it says so. Uninstalling
  // forgets what you saw, so a later install isn't announced as an update.
  const version = versionOf(status)
  useEffect(() => {
    if (status.kind === 'uninstalling') return markSeen(app.id, null)
    if (!version || status.kind === 'installing') return
    const seen = seenVersion(app.id)
    markSeen(app.id, version)
    if (seen && seen !== version) setNews({ kind: 'updated', from: seen, to: version })
  }, [app.id, version, status.kind])

  // News stays up a few seconds, counted only while the window is showing.
  useEffect(() => {
    if (!news) return
    let timer = 0
    const start = () => {
      if (!document.hidden && !timer) timer = window.setTimeout(() => setNews(null), NEWS_FOR_S * 1000)
    }
    start()
    document.addEventListener('visibilitychange', start)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', start)
    }
  }, [news])

  // Turn the card to whatever it should show: Details while asked for, news
  // while there is some, otherwise its front.
  const { figure } = app.art
  const eggSrc = figure?.egg
  const wanted = details ? DETAILS : news
  const wantedKey = viewKey(wanted)
  const wantedRef = useRef(wanted)
  wantedRef.current = wanted
  useEffect(() => {
    const el = flipper.current
    let cancelled = false
    const target = wantedRef.current
    const show = () => {
      setShown(target)
      if (target && eggSrc) {
        setEgg(rollEgg(app.id))
        // Fetched now, so it's ready when the card turns back.
        new Image().src = eggSrc
      }
    }
    void (async () => {
      if (!el || reduced) {
        show()
        shownKey.current = wantedKey
        return
      }
      // Already showing it (a turn was cut short): just settle flat.
      if (shownKey.current === wantedKey) {
        await animate(el, { rotateY: 0 }, { duration: 0.2 })
        return
      }
      await animate(el, { rotateY: 90 }, { duration: 0.22, ease: 'easeIn' })
      if (cancelled) return
      show()
      shownKey.current = wantedKey
      await animate(el, { rotateY: [-90, 0] }, { duration: 0.34, ease: [0.2, 0.9, 0.3, 1.15] })
    })()
    return () => {
      cancelled = true
    }
  }, [wantedKey, reduced, animate, eggSrc, app.id])

  const back = shown !== null

  return (
    <motion.div ref={scope} className={styles.card} style={style as never} data-state={status.kind}>
      <div ref={flipper} className={styles.flipper}>
        <div className={styles.base}>
          <div className={styles.clip}>
            <div className={styles.backdrop} style={{ background: app.art.backdrop }} data-back={back || undefined} />
            <div className={styles.foil} data-foil={app.art.foil} />
            {app.art.lights === 'fairyLights' && !back && <FairyLights />}
            {(status.kind === 'installing' || status.kind === 'updating') && <InstallFill />}
            {status.kind === 'uninstalling' && <InstallFill draining />}
            <div className={styles.scan} />
            <div className={styles.glint} />
            {burst > 0 && <div key={burst} className={styles.flash} />}
          </div>
          <div className={styles.frame} />
          <div className={styles.edge} />
        </div>

        {figure && !back && (
          <div className={styles.figureClip} data-pose={figure.pose} data-contained={breakOut ? undefined : true}>
            <div className={styles.figureStep} style={{ '--break-from': figure.breakFrom ?? '0%' } as CSSProperties}>
              <img className={styles.figure} src={egg && figure.egg ? figure.egg : figure.src} alt="" draggable={false} />
            </div>
          </div>
        )}

        {app.art.front === 'teneluxScreens' && !back && <TeneluxScreens />}
        {app.art.front === 'risingInk' && !back && <RisingInk />}
        {app.art.front === 'pondWithBoth' && !back && <PondWithBoth contained={!breakOut} />}
        {app.art.front === 'pondRig' && !back && <PondRig contained={!breakOut} />}
        {app.art.front === 'pondGlass' && !back && <PondGlass />}

        {shown ? <BackFace app={app} status={status} view={shown} /> : <FrontFace app={app} status={status} pills={pills} hasFigure={!!figure || !!app.art.front} />}
      </div>
      {burst > 0 && <div key={burst} className={styles.ring} aria-hidden />}
    </motion.div>
  )
}

function FrontFace({ app, status, pills, hasFigure }: { app: CardLook; status: AppStatus; pills?: ReactNode; hasFigure: boolean }) {
  const name = app.cardName ?? app.name
  return (
    // A size container: everything inside scales with the card.
    <div className={styles.face} data-has-figure={hasFigure || undefined}>
      <div className={styles.meta}>
        {pills ?? <StatusPill status={status} />}
        <span className={styles.name} data-text={name}>
          {name}
        </span>
        <span className={styles.tagline}>{app.tagline}</span>
      </div>
      <div className={styles.glare} />
    </div>
  )
}

const phaseLabel = (phase: InstallPhase, progress: number, last: string) =>
  phase === 'downloading' ? `Downloading ${Math.floor(progress * 100)}%` : phase === 'verifying' ? 'Verifying' : last

/**
 * What an app is doing, in a pill. `of` names the app, for a card with several;
 * `soon` is for one that isn't out yet.
 */
export function StatusPill({ status, of, soon }: { status: AppStatus; of?: string; soon?: boolean }) {
  const update = updateOf(status)
  let icon: ReactNode
  let label: string
  switch (status.kind) {
    case 'notInstalled':
      icon = <Download className={styles.statusIcon} />
      label = 'Not installed'
      break
    case 'installing':
      icon = <LoaderCircle className={`${styles.statusIcon} ${styles.spin}`} />
      label = phaseLabel(status.phase, status.progress, 'Installing')
      break
    case 'updating':
      icon = <LoaderCircle className={`${styles.statusIcon} ${styles.spin}`} />
      label = phaseLabel(status.phase, status.progress, 'Updating')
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
  if (soon) {
    icon = <Clock className={styles.statusIcon} />
    label = of ? 'Soon' : 'Coming soon'
  }
  return (
    <span className={styles.status} data-state={soon ? 'soon' : status.kind}>
      {icon}
      {of && <span className={styles.statusOf}>{of}</span>}
      <span className={styles.statusLabel}>{label}</span>
      {update && (
        <span className={styles.updateMark}>
          <ArrowUp className={styles.updateIcon} strokeWidth={3} />
          {update}
        </span>
      )}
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

function BackFace({ app, status, view }: { app: CardLook; status: AppStatus; view: BackView }) {
  const version = versionOf(status) ?? ''
  const opened =
    status.kind === 'running' ? 'Open right now' : status.kind === 'installed' ? lastOpenedText(status.lastOpened) : ''
  return (
    <div className={`${styles.face} ${styles.backFace}`}>
      <span className={styles.watermark} aria-hidden>
        {String(app.number).padStart(2, '0')}
      </span>
      <div className={styles.backBody}>
        {view.kind !== 'details' && (
          <span className={styles.backNews}>{view.kind === 'installed' ? 'Just installed' : 'Updated'}</span>
        )}
        <span className={styles.backName}>{app.name}</span>
        <dl className={styles.details}>
          {view.kind === 'updated' ? (
            <>
              <dt>Was</dt>
              <dd>v{view.from}</dd>
              <dt>Now</dt>
              <dd>v{view.to}</dd>
            </>
          ) : (
            <>
              <dt>Version</dt>
              <dd>v{view.kind === 'installed' ? view.version : version}</dd>
              {view.kind === 'details' && opened && (
                <>
                  <dt>Last opened</dt>
                  <dd>{opened}</dd>
                </>
              )}
            </>
          )}
        </dl>
        <span className={styles.backHint}>{status.kind === 'running' ? 'Click to switch to it' : 'Click to launch'}</span>
      </div>
      <div className={styles.glare} />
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
