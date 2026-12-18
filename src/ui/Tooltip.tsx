// The hub's only tooltip. Any element with `data-tip="…"` gets one; the
// native `title` attribute is banned (scripts/check-chrome.mjs).
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import styles from './Tooltip.module.css'

const DELAY_MS = 420
const MARGIN = 8

interface Tip {
  text: string
  anchor: DOMRect
}

export function TooltipLayer() {
  const [tip, setTip] = useState<Tip | null>(null)
  const [pos, setPos] = useState<{ x: number; y: number; above: boolean } | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let timer: number | undefined
    let current: Element | null = null

    const show = (el: Element) => {
      current = el
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        const text = el.getAttribute('data-tip')
        if (text && el.isConnected) setTip({ text, anchor: el.getBoundingClientRect() })
      }, DELAY_MS)
    }
    const hide = () => {
      current = null
      window.clearTimeout(timer)
      setTip(null)
    }
    const tipOf = (t: EventTarget | null) => (t instanceof Element ? t.closest('[data-tip]') : null)

    const onOver = (e: PointerEvent) => {
      const el = tipOf(e.target)
      if (el === current) return
      if (el) show(el)
      else hide()
    }
    const onFocus = (e: FocusEvent) => {
      const el = tipOf(e.target)
      if (el && e.target instanceof Element && e.target.matches(':focus-visible')) show(el)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && hide()

    window.addEventListener('pointerover', onOver)
    window.addEventListener('pointerdown', hide, true)
    window.addEventListener('focusin', onFocus)
    window.addEventListener('focusout', hide)
    window.addEventListener('scroll', hide, true)
    window.addEventListener('blur', hide)
    window.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('pointerover', onOver)
      window.removeEventListener('pointerdown', hide, true)
      window.removeEventListener('focusin', onFocus)
      window.removeEventListener('focusout', hide)
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('blur', hide)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  // Below the anchor, centred; above it when there's no room; always on screen.
  useLayoutEffect(() => {
    if (!tip || !ref.current) return setPos(null)
    const { width, height } = ref.current.getBoundingClientRect()
    const a = tip.anchor
    const above = a.bottom + MARGIN + height > window.innerHeight - MARGIN
    const y = above ? a.top - MARGIN - height : a.bottom + MARGIN
    const x = Math.min(Math.max(a.left + a.width / 2 - width / 2, MARGIN), window.innerWidth - width - MARGIN)
    setPos({ x, y, above })
  }, [tip])

  return (
    <AnimatePresence>
      {tip && (
        <motion.div
          key={tip.text + tip.anchor.x + tip.anchor.y}
          ref={ref}
          role="tooltip"
          className={styles.tip}
          style={{ left: pos?.x ?? -9999, top: pos?.y ?? -9999 }}
          initial={{ opacity: 0, scale: 0.92, y: pos?.above ? 4 : -4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.08 } }}
          transition={{ type: 'spring', stiffness: 520, damping: 30 }}
        >
          {tip.text}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
