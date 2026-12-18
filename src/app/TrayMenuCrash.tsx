// If the tray menu itself crashes, it still offers the two things it must:
// getting back to the hub, and quitting.
import { quitApp, showMain } from '@/lib/native'
import styles from './TrayMenu.module.css'

export function TrayMenuCrash() {
  return (
    <div className={styles.crash} role="menu">
      <p>The menu crashed.</p>
      <button role="menuitem" onClick={() => void showMain()}>
        Open Lunamere
      </button>
      <button role="menuitem" onClick={() => void quitApp()}>
        Quit Lunamere
      </button>
    </div>
  )
}
