// The pointer's effect on a card: tilt (springy) and light position (0..1).
// Its own file so Card.tsx exports only a component, which hot reload needs.
import { useReducedMotionConfig, useSpring } from 'motion/react'
import type { PointerEvent as ReactPointerEvent } from 'react'

/** Degrees of tilt at the card's edge. */
const MAX_TILT = 9
/** Where the light rests when the pointer isn't on the card (0..1). */
const REST = { x: 0.3, y: 0.22 }
const TILT_SPRING = { stiffness: 220, damping: 20, mass: 0.6 }
const LIGHT_SPRING = { stiffness: 160, damping: 22 }

export function useCardPointer() {
  const reduced = useReducedMotionConfig() ?? false
  const rotateX = useSpring(0, TILT_SPRING)
  const rotateY = useSpring(0, TILT_SPRING)
  const x = useSpring(REST.x, LIGHT_SPRING)
  const y = useSpring(REST.y, LIGHT_SPRING)

  const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const nx = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))
    const ny = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))
    if (reduced) {
      x.jump(nx)
      y.jump(ny)
      return
    }
    x.set(nx)
    y.set(ny)
    rotateY.set((nx - 0.5) * 2 * MAX_TILT)
    rotateX.set(-(ny - 0.5) * 2 * MAX_TILT)
  }
  const onPointerLeave = () => {
    rotateX.set(0)
    rotateY.set(0)
    if (reduced) {
      x.jump(REST.x)
      y.jump(REST.y)
    } else {
      x.set(REST.x)
      y.set(REST.y)
    }
  }

  return { rotateX, rotateY, x, y, onPointerMove, onPointerLeave }
}

export type CardPointer = ReturnType<typeof useCardPointer>
