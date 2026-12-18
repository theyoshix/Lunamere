// The tray-or-quit choice, shown on first launch and in Settings.
import { motion } from 'motion/react'
import { Check, Power, PanelBottomClose } from 'lucide-react'
import type { CloseBehavior } from '@/lib/native'
import styles from './CloseChoice.module.css'

const OPTIONS: { value: CloseBehavior; title: string; body: string; icon: typeof Power }[] = [
  {
    value: 'tray',
    title: 'Keep me in the tray',
    body: 'X hides the hub to the tray, and so does launching an app. Quit from the tray icon’s menu.',
    icon: PanelBottomClose,
  },
  {
    value: 'quit',
    title: 'Close completely',
    body: 'X quits the hub, and so does launching an app. Nothing stays running.',
    icon: Power,
  },
]

export function CloseChoice({ value, onChange }: { value: CloseBehavior | null; onChange: (v: CloseBehavior) => void }) {
  return (
    <div className={styles.options} role="radiogroup" aria-label="When I press X">
      {OPTIONS.map(({ value: v, title, body, icon: Icon }, i) => (
        <motion.button
          key={v}
          role="radio"
          aria-checked={value === v}
          className={styles.option}
          data-selected={value === v || undefined}
          onClick={() => onChange(v)}
          autoFocus={i === 0}
          whileHover={{ y: -3 }}
          whileTap={{ scale: 0.97 }}
        >
          <span className={styles.icon}>
            <Icon size={22} />
          </span>
          <span className={styles.title}>{title}</span>
          <span className={styles.body}>{body}</span>
          {value === v && (
            <motion.span layoutId="close-choice-check" className={styles.check}>
              <Check size={14} strokeWidth={3} />
            </motion.span>
          )}
        </motion.button>
      ))}
    </div>
  )
}
