// The tray icon's menu: its own small frameless window (label "tray-menu"),
// opened by src-tauri/src/tray.rs at the cursor and hidden when it loses focus.
import { emitTo } from '@tauri-apps/api/event'
import { LogicalSize, getCurrentWindow } from '@tauri-apps/api/window'
import { motion } from 'motion/react'
import { LayoutGrid, Power, Settings2 } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { quitApp, showMain } from '@/lib/native'
import { Logo } from '@/ui/Logo'
import { MenuPanel } from '@/ui/Menu'
import styles from './TrayMenu.module.css'

export function TrayMenu() {
  const ref = useRef<HTMLDivElement>(null)
  // Bumped each time the menu opens, to replay its entrance.
  const [opened, setOpened] = useState(0)

  // Fit the window to the menu, so no transparent margin catches clicks.
  useLayoutEffect(() => {
    if (!ref.current) return
    const { width, height } = ref.current.getBoundingClientRect()
    void getCurrentWindow().setSize(new LogicalSize(Math.ceil(width), Math.ceil(height)))
  }, [])

  useEffect(() => {
    const unlisten = getCurrentWindow().onFocusChanged(({ payload }) => payload && setOpened((n) => n + 1))
    return () => void unlisten.then((f) => f())
  }, [])

  return (
    <div ref={ref} className={styles.root}>
      <motion.div
        key={opened}
        className={styles.inner}
        initial={{ opacity: 0, y: 10, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 520, damping: 30 }}
      >
        <MenuPanel
          key={opened}
          heading={
            <span className={styles.header}>
              <Logo size={14} />
              Lunamere
            </span>
          }
          items={[
            { label: 'Open Lunamere', icon: <LayoutGrid size={14} />, onSelect: () => void showMain() },
            {
              label: 'Settings',
              icon: <Settings2 size={14} />,
              onSelect: () => void emitTo('main', 'open-settings').then(showMain),
            },
            'separator',
            { label: 'Quit Lunamere', icon: <Power size={14} />, danger: true, onSelect: () => void quitApp() },
          ]}
        />
      </motion.div>
    </div>
  )
}
