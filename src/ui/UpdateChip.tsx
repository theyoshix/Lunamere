// "Update ready" in the title bar: a new version of Lunamere has downloaded
// and waits for you. Clicking it installs the update and restarts the hub.
// Until then, nothing changes. (The title bar is outside every error
// boundary, so this keeps to the plainest code and reports failures as toasts.)
import { listen } from '@tauri-apps/api/event'
import { ArrowUpCircle, LoaderCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { reportError } from '@/lib/errors'
import { HUB_UPDATE_READY, hubUpdate, installHubUpdate, type HubUpdate } from '@/lib/native'
import styles from './TitleBar.module.css'

export function UpdateChip() {
  const [update, setUpdate] = useState<HubUpdate | null>(null)
  const [restarting, setRestarting] = useState(false)

  useEffect(() => {
    // Listen first, then ask: an update can be ready as the page loads, and
    // asking first could miss it in between.
    const unlisten = listen<HubUpdate>(HUB_UPDATE_READY, (e) => setUpdate(e.payload))
    void unlisten.then(hubUpdate).then((u) => u && setUpdate(u), () => {})
    return () => void unlisten.then((f) => f())
  }, [])

  if (!update) return null

  const restart = async () => {
    setRestarting(true)
    try {
      // On success the hub closes and the installer takes over.
      await installHubUpdate()
    } catch (e) {
      setRestarting(false)
      reportError(e, "Couldn't update Lunamere")
    }
  }

  return (
    <button
      className={styles.update}
      data-tip={`Lunamere ${update.version} is downloaded. Restart to finish updating.`}
      aria-label={`Update ready: Lunamere ${update.version}. Restart to update.`}
      disabled={restarting}
      onClick={() => void restart()}
    >
      {restarting ? <LoaderCircle size={14} className={styles.spin} /> : <ArrowUpCircle size={14} />}
      <span className={styles.updateLabel}>{restarting ? 'Restarting…' : 'Update ready'}</span>
      {!restarting && <span className={styles.updateAction}>Restart</span>}
    </button>
  )
}
