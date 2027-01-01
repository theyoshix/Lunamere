// Turning the board's pages: which one is in view, going to one, and the
// mouse wheel. Touchpads and Shift+wheel scroll sideways natively, and CSS
// scroll snapping settles them on a card.
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { useReducedMotionConfig } from 'motion/react'

/** Wheel travel that turns a page: one notch of a mouse wheel is about 100. */
const WHEEL_STEP = 50
/** One turn per flick: wheel events within this long of a turn are ignored. */
const WHEEL_REST = 420

export function usePages(ref: RefObject<HTMLElement | null>, count: number, stride: number) {
  const reduced = useReducedMotionConfig()
  const [current, setCurrent] = useState(0)
  /** Where the board is headed, so quick presses add up while it's still moving. */
  const target = useRef(0)

  const go = useCallback(
    (page: number) => {
      const el = ref.current
      if (!el) return
      target.current = Math.min(count - 1, Math.max(0, page))
      // The last page can be part full; the browser stops at the board's end.
      el.scrollTo({ left: target.current * stride, behavior: reduced ? 'instant' : 'smooth' })
    },
    [ref, count, stride, reduced],
  )

  useEffect(() => {
    const el = ref.current
    if (!el || count < 2) return
    const read = () => {
      const end = el.scrollWidth - el.clientWidth
      return el.scrollLeft >= end - 2 ? count - 1 : Math.min(count - 1, Math.round(el.scrollLeft / stride))
    }
    const onScroll = () => setCurrent(read())
    const onEnd = () => {
      target.current = read()
      setCurrent(target.current)
    }

    let travel = 0
    let last = 0
    let turned = 0
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return
      e.preventDefault()
      if (e.timeStamp - turned < WHEEL_REST) return
      if (e.timeStamp - last > 200) travel = 0
      last = e.timeStamp
      travel += e.deltaMode === WheelEvent.DOM_DELTA_LINE ? e.deltaY * 33 : e.deltaY
      if (Math.abs(travel) < WHEEL_STEP) return
      go(target.current + Math.sign(travel))
      turned = e.timeStamp
      travel = 0
    }

    // Its width decides where the last page is, so look again when that changes.
    const sizes = new ResizeObserver(onEnd)
    sizes.observe(el)
    if (el.firstElementChild) sizes.observe(el.firstElementChild)

    onEnd()
    el.addEventListener('scroll', onScroll, { passive: true })
    el.addEventListener('scrollend', onEnd)
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      sizes.disconnect()
      el.removeEventListener('scroll', onScroll)
      el.removeEventListener('scrollend', onEnd)
      el.removeEventListener('wheel', onWheel)
    }
  }, [ref, count, stride, go])

  return { page: Math.min(current, count - 1), go }
}
