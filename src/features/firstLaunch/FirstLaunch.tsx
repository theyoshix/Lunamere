// Shown until the close behavior is chosen. It can't be dismissed: the hub
// needs the answer before X can mean anything.
import type { CloseBehavior } from '@/lib/native'
import { Modal, ModalHeading } from '@/ui/Modal'
import { CloseChoice } from '@/features/settings/CloseChoice'
import styles from '@/features/settings/Settings.module.css'

export function FirstLaunch({ open, onChoose }: { open: boolean; onChoose: (v: CloseBehavior) => void }) {
  return (
    <Modal open={open} labelledBy="first-launch-title" wide>
      <ModalHeading id="first-launch-title" kicker="Welcome to Lunamere">
        One choice first
      </ModalHeading>
      <p className={styles.lead}>When you press X, or launch one of your apps, what should the hub do?</p>
      <CloseChoice value={null} onChange={onChoose} />
      <p className={styles.foot}>You can change this any time in Settings.</p>
    </Modal>
  )
}
