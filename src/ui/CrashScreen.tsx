// The last line of defence: the whole hub crashed, title bar included. A
// frameless window without its title bar can't be moved or closed, so this
// brings its own: drag region, minimise and close. Tauri is only called when
// a button is pressed, so this renders even if Tauri itself is what failed.
import { Minus, X } from 'lucide-react'
import { useEffect } from 'react'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { closeMain, quitApp, showMain } from '@/lib/native'
import { CrashPanel } from './CrashPanel'
import type { Crash } from './ErrorBoundary'
import styles from './CrashScreen.module.css'

/** X still honours the tray setting; if the backend can't answer, quit. */
const close = () => void closeMain().catch(() => quitApp().catch(() => window.close()))
const minimise = () => {
  try {
    void getCurrentWindow().minimize()
  } catch {
    /* No Tauri: nothing to minimise. */
  }
}

export function CrashScreen(crash: Crash) {
  // A crash before first paint would leave the window hidden: show it now.
  useEffect(() => void showMain().catch(() => {}), [])

  return (
    <div className={styles.screen}>
      <header className={styles.bar} data-tauri-drag-region>
        <span className={styles.label}>LUNAMERE · crashed</span>
        <button className={styles.button} aria-label="Minimise" onClick={minimise}>
          <Minus size={16} />
        </button>
        <button className={`${styles.button} ${styles.close}`} aria-label="Close" onClick={close}>
          <X size={17} />
        </button>
      </header>
      <div className={styles.body}>
        <CrashPanel
          {...crash}
          variant="screen"
          heading="The hub crashed"
          body="Something broke badly enough to take the whole window down. Your apps are fine: nothing was installed or changed. Try again, or reload the hub."
        />
      </div>
    </div>
  )
}
