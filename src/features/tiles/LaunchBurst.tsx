// Launching an app: a burst of its colour expands from its card until it
// fills the window, then clears, as if the hub opens into the app. An app
// with its own effect launches through that instead (Tenelux's hex shield
// tessellating over the window, Inkwell's ink flooding it). Under reduced
// motion it's a brief tint of the whole window instead.
import { motion, useReducedMotionConfig } from 'motion/react'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import type { Ambient, RoomEffect } from '@/features/ambient/ambient'
import { EffectLaunch } from '@/features/ambient/RoomEffect'
import styles from './LaunchBurst.module.css'

export interface Burst {
  id: number
  card: Ambient['card']
  palette: [string, string, string]
  effect?: RoomEffect
}

export function LaunchBurst({ burst, onDone }: { burst: Burst; onDone: () => void }) {
  const reduced = useReducedMotionConfig() ?? false
  const [noEffect, setNoEffect] = useState(false)

  if (burst.effect && !reduced && !noEffect) {
    return (
      <EffectLaunch
        effect={burst.effect}
        card={burst.card}
        palette={burst.palette}
        onDone={onDone}
        onFail={() => setNoEffect(true)}
      />
    )
  }

  const [a, b, c] = burst.palette
  const { x, y } = burst.card
  const at = `${x}px ${y}px`
  // Far enough to cover the window's farthest corner, in pixels (one unit
  // throughout, so the size blends smoothly).
  const reach = Math.ceil(
    Math.max(
      Math.hypot(x, y),
      Math.hypot(window.innerWidth - x, y),
      Math.hypot(x, window.innerHeight - y),
      Math.hypot(window.innerWidth - x, window.innerHeight - y),
    ),
  )
  const background = `radial-gradient(circle at ${at}, white 0%, ${a} 14%, ${c} 45%, color-mix(in srgb, ${b} 40%, black) 100%)`

  return createPortal(
    <motion.div
      className={styles.burst}
      style={{ background }}
      initial={reduced ? { opacity: 0 } : { opacity: 1, clipPath: `circle(0px at ${at})` }}
      animate={
        reduced
          ? { opacity: [0, 0.5, 0] }
          : { opacity: [1, 1, 0], clipPath: [`circle(0px at ${at})`, `circle(${reach}px at ${at})`, `circle(${reach}px at ${at})`] }
      }
      transition={{ duration: reduced ? 0.8 : 1.15, times: [0, 0.55, 1], ease: [0.3, 0.6, 0.2, 1] }}
      onAnimationComplete={onDone}
      aria-hidden
    />,
    document.body,
  )
}
