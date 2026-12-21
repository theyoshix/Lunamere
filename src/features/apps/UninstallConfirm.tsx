// Asks before uninstalling, and says plainly what goes and what stays. By
// default the app's data stays (as every uninstaller does); one switch
// removes it too, listing each folder and its size first. Caches are
// deleted outright; the rest goes to the Recycle Bin.
import { AnimatePresence, motion } from 'motion/react'
import { Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { dataReport, type DataFolder } from '@/lib/native'
import { formatBytes } from '@/lib/format'
import { appKicker, Modal, ModalHeading } from '@/ui/Modal'
import { useHeldRoom } from '@/features/ambient/ambient'
import { Toggle } from '@/ui/Toggle'
import settings from '@/features/settings/Settings.module.css'
import { cancelUninstall, confirmUninstall, usePendingUninstall } from './actions'
import { DataFolders, total } from './DataFolders'
import { getStatus, versionOf } from './status'
import styles from './UninstallConfirm.module.css'

export function UninstallConfirm() {
  const app = usePendingUninstall()
  useHeldRoom(app)
  const version = app ? versionOf(getStatus(app.id)) : null
  const [folders, setFolders] = useState<DataFolder[] | null>(null)
  const [deleteData, setDeleteData] = useState(false)

  useEffect(() => {
    setDeleteData(false)
    setFolders(null)
    if (!app) return
    let live = true
    dataReport(app.id).then(
      (r) => live && setFolders(r.folders.filter((f) => !f.legacy)),
      () => live && setFolders([]),
    )
    return () => {
      live = false
    }
  }, [app])

  const hasContent = folders?.some((f) => f.hasContent) ?? false

  return (
    <Modal open={app !== null} onClose={cancelUninstall} labelledBy="uninstall-title" accent={app?.accent}>
      {app && (
        <div>
          <ModalHeading id="uninstall-title" kicker={appKicker(app, 'Uninstall')}>
            Uninstall {app.name}?
          </ModalHeading>
          <p className={settings.lead}>
            This removes {app.name}
            {version ? ` ${version}` : ''} from this PC, using its own uninstaller.
          </p>
          <ul className={styles.facts}>
            {deleteData ? (
              <li>Its data goes too: caches are deleted, everything else goes to the Recycle Bin.</li>
            ) : (
              <li>Your documents and {app.name}'s settings are kept.</li>
            )}
            <li>You can install it again from its card at any time.</li>
          </ul>

          {folders && folders.length > 0 && (
            <>
              <Toggle
                label="Also delete its data"
                description={`${formatBytes(total(folders))} in ${folders.length === 1 ? 'one folder' : `${folders.length} folders`}`}
                checked={deleteData}
                onChange={setDeleteData}
              />
              <AnimatePresence initial={false}>
                {deleteData && (
                  <motion.div
                    className={styles.reveal}
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 380, damping: 34 }}
                  >
                    <DataFolders folders={folders} />
                    {hasContent && (
                      <p className={styles.warning}>
                        {app.dataWarning ??
                          `This includes things you made in ${app.name} and haven't saved as files. Save anything you want to keep first.`}{' '}
                        They'll be in the Recycle Bin if you change your mind.
                      </p>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </>
          )}

          <div className={`${styles.actions} ${styles.spaced}`}>
            <button className={styles.button} onClick={cancelUninstall} autoFocus>
              Keep it
            </button>
            <button className={`${styles.button} ${styles.danger}`} onClick={() => void confirmUninstall(deleteData)}>
              <Trash2 size={15} />
              {deleteData ? 'Uninstall and delete data' : 'Uninstall'}
            </button>
          </div>
        </div>
      )}
    </Modal>
  )
}
