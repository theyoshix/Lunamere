// Follow Windows / Full / Reduced. "Follow Windows" says what Windows is
// currently asking for, so it's clear why animations are on or off.
import { motion } from 'motion/react'
import { Monitor, Sparkles, Waves } from 'lucide-react'
import type { Motion } from '@/lib/native'
import { useSystemReducedMotion } from '@/lib/useSettings'
import styles from './MotionChoice.module.css'

export function MotionChoice({ value, onChange }: { value: Motion; onChange: (v: Motion) => void }) {
  const systemReduced = useSystemReducedMotion()
  const options: { value: Motion; label: string; note: string; icon: typeof Monitor }[] = [
    {
      value: 'system',
      label: 'Follow Windows',
      note: systemReduced ? 'Windows animations are off, so this is reduced' : 'Windows animations are on, so this is full',
      icon: Monitor,
    },
    { value: 'full', label: 'Full', note: 'Everything moves, whatever Windows says', icon: Sparkles },
    { value: 'reduced', label: 'Reduced', note: 'No drifting, sweeping or springing', icon: Waves },
  ]

  const onKeyDown = (e: React.KeyboardEvent) => {
    const i = options.findIndex((o) => o.value === value)
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = options[(i + step + options.length) % options.length]
    onChange(next.value)
    requestAnimationFrame(() => e.currentTarget.querySelector<HTMLElement>('[aria-checked="true"]')?.focus())
  }

  const current = options.find((o) => o.value === value)

  return (
    <div>
      <div className={styles.track} role="radiogroup" aria-label="Motion" onKeyDown={onKeyDown}>
        {options.map(({ value: v, label, icon: Icon }) => (
          <button
            key={v}
            role="radio"
            aria-checked={value === v}
            tabIndex={value === v ? 0 : -1}
            className={styles.segment}
            data-selected={value === v || undefined}
            onClick={() => onChange(v)}
          >
            {value === v && (
              <motion.span layoutId="motion-choice-pill" className={styles.pill} transition={{ type: 'spring', stiffness: 500, damping: 34 }} />
            )}
            <Icon size={15} className={styles.icon} />
            <span className={styles.label}>{label}</span>
          </button>
        ))}
      </div>
      <p className={styles.note} aria-live="polite">
        {current?.note}
      </p>
    </div>
  )
}
