// Asks before uninstalling. Says plainly what goes and what stays: a silent
// uninstall removes the app but keeps its documents and settings.
import { Trash2 } from 'lucide-react'
import { Modal } from '@/ui/Modal'
import settings from '@/features/settings/Settings.module.css'
import { cancelUninstall, confirmUninstall, usePendingUninstall } from './actions'
import { getStatus, versionOf } from './status'
import styles from './UninstallConfirm.module.css'

export function UninstallConfirm() {
  const app = usePendingUninstall()
  const version = app ? versionOf(getStatus(app.id)) : null

  return (
    <Modal open={app !== null} onClose={cancelUninstall} labelledBy="uninstall-title">
      {app && (
        <div style={{ ['--tile-accent' as string]: app.accent }}>
          <h2 id="uninstall-title" className={settings.heading}>
            Uninstall {app.name}?
          </h2>
          <p className={settings.lead}>
            This removes {app.name}
            {version ? ` ${version}` : ''} from this PC, using its own uninstaller.
          </p>
          <ul className={styles.facts}>
            <li>Your documents and {app.name}'s settings are kept.</li>
            <li>You can install it again from its card at any time.</li>
          </ul>
          <div className={styles.actions}>
            <button className={styles.button} onClick={cancelUninstall} autoFocus>
              Keep it
            </button>
            <button className={`${styles.button} ${styles.danger}`} onClick={() => void confirmUninstall()}>
              <Trash2 size={15} />
              Uninstall
            </button>
          </div>
        </div>
      )}
    </Modal>
  )
}
