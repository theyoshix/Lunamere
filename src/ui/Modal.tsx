import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, type ReactNode } from 'react'
import styles from './Modal.module.css'

interface Props {
  open: boolean
  /** Omit to make the modal undismissable (first launch). */
  onClose?: () => void
  labelledBy: string
  children: ReactNode
  wide?: boolean
}

export function Modal({ open, onClose, labelledBy, children, wide }: Props) {
  const panel = useRef<HTMLDivElement>(null)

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
