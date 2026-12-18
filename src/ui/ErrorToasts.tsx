// Errors from outside rendering (lib/errors.ts), as toasts in the bottom-right.
// Each leaves on its own after LIFETIME_MS; hovering or focusing it pauses the
// countdown, so it never disappears while being read.
import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, ClipboardCopy, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { dismissError, useReportedErrors, type ReportedError } from '@/lib/errors'
import styles from './ErrorToasts.module.css'

const LIFETIME_MS = 12_000

export function ErrorToasts() {
  const errors = useReportedErrors()
  return (
    <div className={styles.stack} aria-live="assertive">
      <AnimatePresence initial={false}>
        {errors.map((e) => (
          <Toast key={e.id} error={e} />
        ))}
      </AnimatePresence>
    </div>
  )
}

function Toast({ error }: { error: ReportedError }) {
  const [paused, setPaused] = useState(false)
  const [copied, setCopied] = useState(false)
  const remaining = useRef(LIFETIME_MS)
  const startedAt = useRef(0)

  // A repeat of the same error starts the countdown over.
  useEffect(() => {
    remaining.current = LIFETIME_MS
  }, [error.count])

  useEffect(() => {
    if (paused) return
    startedAt.current = performance.now()
    const t = window.setTimeout(() => dismissError(error.id), remaining.current)
    return () => {
      window.clearTimeout(t)
      remaining.current -= performance.now() - startedAt.current
    }
  }, [paused, error.id, error.count])

  const copy = () =>
    void navigator.clipboard.writeText(error.details).then(
      () => setCopied(true),
      () => setCopied(false),
    )

  return (
    <motion.div
      layout
      role="alert"
      className={styles.toast}
      initial={{ opacity: 0, x: 80, scale: 0.9 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: 60, scale: 0.95, transition: { duration: 0.18 } }}
      transition={{ type: 'spring', stiffness: 420, damping: 30 }}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <span className={styles.icon}>
        <AlertTriangle size={18} />
      </span>
      <div className={styles.text}>
        <div className={styles.title}>
          {error.title}
          {error.count > 1 && (
            <motion.span key={error.count} className={styles.count} initial={{ scale: 1.6 }} animate={{ scale: 1 }}>
              ×{error.count}
            </motion.span>
          )}
        </div>
        <div className={styles.message}>{error.message}</div>
        <button className={styles.copy} onClick={copy}>
          <ClipboardCopy size={13} /> {copied ? 'Copied' : 'Copy details'}
        </button>
      </div>
      <button className={styles.dismiss} aria-label="Dismiss" data-tip="Dismiss" onClick={() => dismissError(error.id)}>
        <X size={15} />
      </button>
      {/* The countdown: drains over the toast's lifetime, freezes while paused. */}
      <span
        key={error.count}
        className={styles.timer}
        style={{ ['--life' as string]: `${LIFETIME_MS}ms`, animationPlayState: paused ? 'paused' : 'running' }}
      />
    </motion.div>
  )
}
