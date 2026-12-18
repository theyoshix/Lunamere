// Applies the motion setting to both animation systems: Motion (springs,
// entrances) through MotionConfig, and CSS (background, sheens) through
// html[data-motion], which base.css reads.
import { MotionConfig } from 'motion/react'
import { useEffect, type ReactNode } from 'react'
import type { Motion } from '@/lib/native'

const REDUCED_MOTION = { system: 'user', full: 'never', reduced: 'always' } as const

export function MotionRoot({ motion, children }: { motion: Motion; children: ReactNode }) {
  useEffect(() => {
    document.documentElement.dataset.motion = motion
  }, [motion])

  return <MotionConfig reducedMotion={REDUCED_MOTION[motion]}>{children}</MotionConfig>
}
