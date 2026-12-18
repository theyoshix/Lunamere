// The window frame. The bar is a drag region (drag to move, double-click to
// maximise, drag to a screen edge to snap); its buttons are not.
import { getCurrentWindow } from '@tauri-apps/api/window'
import { Copy, Minus, Settings2, Square, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { closeMain, type CloseBehavior } from '@/lib/native'
import { Logo } from './Logo'
import styles from './TitleBar.module.css'
import { UpdateChip } from './UpdateChip'

export function TitleBar({ closeBehavior, onOpenSettings }: { closeBehavior: CloseBehavior | null; onOpenSettings: () => void }) {
  const win = getCurrentWindow()
  const [maximized, setMaximized] = useState(false)

  useEffect(() => {
    const sync = () => void win.isMaximized().then(setMaximized)
    sync()
    const unlisten = win.onResized(sync)
    return () => void unlisten.then((f) => f())
  }, [win])

  return (
    <header className={styles.bar} data-tauri-drag-region data-maximized={maximized || undefined}>
      <div className={styles.brand}>
        <Logo size={20} />
        <span className={styles.wordmark}>LUNAMERE</span>
      </div>

      <div className={styles.controls}>
        <UpdateChip />
        <button className={styles.button} data-tip="Settings" aria-label="Settings" onClick={onOpenSettings}>
          <Settings2 size={16} />
        </button>
        <span className={styles.divider} />
        <button className={styles.button} data-tip="Minimise" aria-label="Minimise" onClick={() => win.minimize()}>
          <Minus size={16} />
        </button>
        <button
          className={styles.button}
          data-tip={maximized ? 'Restore' : 'Maximise'}
          aria-label={maximized ? 'Restore' : 'Maximise'}
          onClick={() => win.toggleMaximize()}
        >
          {maximized ? <Copy size={13} style={{ transform: 'scaleX(-1)' }} /> : <Square size={13} />}
        </button>
        <button
          className={`${styles.button} ${styles.close}`}
          data-tip={closeBehavior === 'tray' ? 'Close to tray' : 'Quit'}
          aria-label={closeBehavior === 'tray' ? 'Close to tray' : 'Quit'}
          onClick={() => void closeMain()}
        >
          <X size={17} />
        </button>
      </div>
    </header>
  )
}
