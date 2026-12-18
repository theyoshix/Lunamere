// An on/off switch with a label and a line of explanation. The whole row is
// the control; Space or Enter flips it.
import { motion } from 'motion/react'
import styles from './Toggle.module.css'

interface Props {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  description?: string
}

export function Toggle({ checked, onChange, label, description }: Props) {
  return (
    <button role="switch" aria-checked={checked} className={styles.row} data-on={checked || undefined} onClick={() => onChange(!checked)}>
      <span className={styles.text}>
        <span className={styles.label}>{label}</span>
        {description && <span className={styles.description}>{description}</span>}
      </span>
      <span className={styles.track}>
        <motion.span layout className={styles.knob} transition={{ type: 'spring', stiffness: 700, damping: 32 }} />
      </span>
    </button>
  )
}
