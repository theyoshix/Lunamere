import { X } from 'lucide-react'
import type { CloseBehavior, Motion, Packing } from '@/lib/native'
import { Modal, ModalHeading } from '@/ui/Modal'
import { Toggle } from '@/ui/Toggle'
import { CloseChoice } from './CloseChoice'
import { MotionChoice } from './MotionChoice'
import styles from './Settings.module.css'

interface Props {
  open: boolean
  onClose: () => void
  closeBehavior: CloseBehavior | null
  onCloseBehavior: (v: CloseBehavior) => void
  motion: Motion
  onMotion: (v: Motion) => void
  packing: Packing
  onPacking: (v: Packing) => void
}

export function SettingsModal({ open, onClose, closeBehavior, onCloseBehavior, motion, onMotion, packing, onPacking }: Props) {
  return (
    <Modal open={open} onClose={onClose} labelledBy="settings-title" wide>
      <button className={styles.dismiss} data-tip="Close settings" aria-label="Close settings" onClick={onClose}>
        <X size={18} />
      </button>
      <ModalHeading id="settings-title" kicker="Lunamere">
        Settings
      </ModalHeading>
      <h3 className={styles.section}>When I press X</h3>
      <CloseChoice value={closeBehavior} onChange={onCloseBehavior} />
      <h3 className={`${styles.section} ${styles.spaced}`}>Motion</h3>
      <MotionChoice value={motion} onChange={onMotion} />
      <h3 className={`${styles.section} ${styles.spaced}`}>Tiles</h3>
      <Toggle
        label="Fill gaps"
        description={
          packing === 'fill'
            ? 'Smaller tiles move up to fill holes, even if that changes their order'
            : 'Tiles stay in your order, even if that leaves holes'
        }
        checked={packing === 'fill'}
        onChange={(on) => onPacking(on ? 'fill' : 'ordered')}
      />
    </Modal>
  )
}
