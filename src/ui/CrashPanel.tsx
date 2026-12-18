// What a crash looks like: loud, but the message, the way out and the details
// are always readable. Deliberately free of anything that could itself fail:
// no Motion, no Tauri calls while rendering, no settings.
import { useState } from 'react'
import { ChevronDown, ClipboardCopy, RefreshCw, RotateCcw } from 'lucide-react'
import type { Crash } from './ErrorBoundary'
import styles from './CrashPanel.module.css'

interface Props extends Crash {
  /** Big heading, e.g. "The board crashed". (Not `title`: that's the native-tooltip attribute.) */
  heading: string
  /** One plain sentence on what still works. */
  body: string
  /** `screen` fills the window; `inline` fills its section. */
  variant?: 'screen' | 'inline'
}

export function CrashPanel({ heading, body, error, componentStack, reset, variant = 'inline' }: Props) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const details = `${error.name}: ${error.message}\n\n${error.stack ?? ''}\n\nComponent stack:${componentStack}`

  const copy = () =>
    void navigator.clipboard
      .writeText(details)
      .then(() => setCopied(true))
      .catch(() => setOpen(true))

  return (
    <div className={styles.wrap} data-variant={variant} role="alert">
      <div className={styles.card}>
        <div className={styles.glitch} data-text={heading} aria-hidden>
          {heading}
        </div>
        <h2 className={styles.srOnly}>{heading}</h2>
        <p className={styles.body}>{body}</p>
        <p className={styles.message}>
          <span className={styles.errorName}>{error.name}</span> {error.message}
        </p>

        <div className={styles.actions}>
          <button className={`${styles.button} ${styles.primary}`} onClick={reset}>
            <RotateCcw size={15} /> Try again
          </button>
          <button className={styles.button} onClick={() => location.reload()}>
            <RefreshCw size={15} /> Reload the hub
          </button>
          <button className={styles.button} onClick={copy}>
            <ClipboardCopy size={15} /> {copied ? 'Copied' : 'Copy details'}
          </button>
        </div>

        <button className={styles.toggle} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <ChevronDown size={14} className={styles.chevron} data-open={open || undefined} />
          {open ? 'Hide details' : 'Show details'}
        </button>
        {open && <pre className={styles.details}>{details}</pre>}
      </div>
    </div>
  )
}
