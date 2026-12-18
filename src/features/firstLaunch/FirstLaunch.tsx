// Shown until the close behavior is chosen. It can't be dismissed: the hub
// needs the answer before X can mean anything.
import type { CloseBehavior } from '@/lib/native'
import { Modal } from '@/ui/Modal'
import { CloseChoice } from '@/features/settings/CloseChoice'
import styles from '@/features/settings/Settings.module.css'

export function FirstLaunch({ open, onChoose }: { open: boolean; onChoose: (v: CloseBehavior) => void }) {
  return (
    <Modal open={open} labelledBy="first-launch-title" wide>
      <h2 id="first-launch-title" className={styles.heading}>
        One choice first
      </h2>
      <p className={styles.lead}>When you press X, or launch one of your apps, what should the hub do?</p>
      <CloseChoice value={null} onChange={onChoose} />
      <p className={styles.foot}>You can change this any time in Settings.</p>
    </Modal>
  )
}
