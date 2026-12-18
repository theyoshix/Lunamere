import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import styles from './Modal.module.css'

interface Props {
  open: boolean
  /** Omit to make the modal undismissable (first launch). */
  onClose?: () => void
  labelledBy: string
  children: ReactNode
  wide?: boolean
  /** The colour it's drawn in: an app's dialog takes the app's accent. Omit for the hub's own. */
  accent?: string
}

/**
 * A dialog, drawn like the cards: a dark panel with scanlines and an inner
 * frame, in one colour (Modal.module.css remaps the theme's accents to it).
 */
export function Modal({ open, onClose, labelledBy, children, wide, accent }: Props) {
  const panel = useRef<HTMLDivElement>(null)
  // Kept through the closing animation, after the caller has let go of its app.
  const lastAccent = useRef(accent)
  if (open) lastAccent.current = accent
  const tint = { ['--tile-accent' as string]: lastAccent.current ?? 'var(--hub-accent)' } as CSSProperties

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) onClose()
      // Keep Tab inside the modal.
      if (e.key === 'Tab' && panel.current) {
        const f = [...panel.current.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex]:not([tabindex="-1"])')]
        if (!f.length) return
        const [first, last] = [f[0], f[f.length - 1]]
        if (e.shiftKey && document.activeElement === first) (last.focus(), e.preventDefault())
        else if (!e.shiftKey && document.activeElement === last) (first.focus(), e.preventDefault())
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className={styles.scrim}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onPointerDown={(e) => e.target === e.currentTarget && onClose?.()}
        >
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby={labelledBy}
            className={styles.panel}
            data-wide={wide || undefined}
            style={tint}
            initial={{ opacity: 0, y: 30, scale: 0.94, rotateX: 12 }}
            animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 340, damping: 26 }}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/**
 * A dialog's title, set like a card's name: a small mono line above it
 * ("Nº 02 · Install"), then the name in the display face.
 */
export function ModalHeading({ id, kicker, children }: { id: string; kicker: ReactNode; children: ReactNode }) {
  return (
    <header className={styles.heading}>
      <p className={styles.kicker}>{kicker}</p>
      <h2 id={id} className={styles.title}>
        {children}
      </h2>
    </header>
  )
}

/** The kicker for an app's dialog: its card number and what the dialog is for. */
export const appKicker = (app: { number: number }, what: string) => `Nº ${String(app.number).padStart(2, '0')} · ${what}`
