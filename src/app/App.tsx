import { listen } from '@tauri-apps/api/event'
import { useEffect, useRef, useState } from 'react'
import { AmbientField } from '@/features/ambient/AmbientField'
import { useAppStatusSync } from '@/features/apps/sync'
import { InstallDialog } from '@/features/apps/InstallDialog'
import { StorageDialog } from '@/features/apps/StorageDialog'
import { UninstallConfirm } from '@/features/apps/UninstallConfirm'
import { FirstLaunch } from '@/features/firstLaunch/FirstLaunch'
import { SettingsModal } from '@/features/settings/SettingsModal'
import { TileGrid } from '@/features/tiles/TileGrid'
import { useDevCrash } from '@/lib/devCrash'
import { setCloseBehavior, setMotion, setPacking, showMain, type Settings } from '@/lib/native'
import { CrashPanel } from '@/ui/CrashPanel'
import { ErrorBoundary } from '@/ui/ErrorBoundary'
import { TitleBar } from '@/ui/TitleBar'
import styles from './App.module.css'

export function App({ settings }: { settings: Settings | null }) {
  useDevCrash('app')
  useAppStatusSync()
  const [settingsOpen, setSettingsOpen] = useState(false)

  // The window starts hidden; show it once the first themed frame is painted.
  const shown = useRef(false)
  useEffect(() => {
    if (!settings || shown.current) return
    shown.current = true
    requestAnimationFrame(() => requestAnimationFrame(() => void showMain()))
  }, [settings])

  // The tray menu's Settings item.
  useEffect(() => {
    const unlisten = listen('open-settings', () => setSettingsOpen(true))
    return () => void unlisten.then((f) => f())
  }, [])

  const closeBehavior = settings?.closeBehavior ?? null

  return (
    <div className={styles.shell}>
      <AmbientField />
      <TitleBar closeBehavior={closeBehavior} onOpenSettings={() => setSettingsOpen(true)} />
      {/* The title bar stays outside every boundary below: if anything else
          crashes, the window can still be moved, minimised and closed. */}
      <main className={styles.main}>
        <ErrorBoundary
          name="board"
          fallback={(crash) => (
            <CrashPanel
              {...crash}
              heading="The board crashed"
              body="Your tiles couldn't be drawn. Everything else still works, and your apps are untouched."
            />
          )}
        >
          <TileGrid packing={settings?.packing ?? 'ordered'} />
        </ErrorBoundary>
      </main>
      <ErrorBoundary
        name="dialogs"
        fallback={(crash) => (
          <div className={styles.dialogCrash}>
            <CrashPanel
              {...crash}
              reset={() => {
                setSettingsOpen(false)
                crash.reset()
              }}
              heading="This dialog crashed"
              body="Nothing was saved halfway: each setting is saved the moment you change it."
            />
          </div>
        )}
      >
        <FirstLaunch open={settings !== null && closeBehavior === null} onChoose={(v) => void setCloseBehavior(v)} />
        <SettingsModal
          open={settingsOpen && closeBehavior !== null}
          onClose={() => setSettingsOpen(false)}
          closeBehavior={closeBehavior}
          onCloseBehavior={(v) => void setCloseBehavior(v)}
          motion={settings?.motion ?? 'system'}
          onMotion={(v) => void setMotion(v)}
          packing={settings?.packing ?? 'ordered'}
          onPacking={(v) => void setPacking(v)}
        />
        <InstallDialog />
        <UninstallConfirm />
        <StorageDialog />
      </ErrorBoundary>
    </div>
  )
}
