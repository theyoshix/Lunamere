import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import '@fontsource/chakra-petch/600.css'
import '@fontsource/chakra-petch/700.css'
import './theme/tokens.css'
import './theme/base.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { MotionRoot } from './app/MotionRoot'
import { TrayMenu } from './app/TrayMenu'
import { emitTo, listen } from '@tauri-apps/api/event'
import { TRAY_ERROR, describe, installGlobalErrorHandlers, showError, type DescribedError } from './lib/errors'
import { installDevErrorKeys } from './lib/devCrash'
import { installNoBrowserDefaults } from './lib/noBrowserDefaults'
import { useSettings } from './lib/useSettings'
import { CrashScreen } from './ui/CrashScreen'
import { ErrorBoundary } from './ui/ErrorBoundary'
import { ContextMenuProvider } from './ui/Menu'
import { TrayMenuCrash } from './app/TrayMenuCrash'
import { ErrorToasts } from './ui/ErrorToasts'
import { TooltipLayer } from './ui/Tooltip'

// In a plain browser during development, stand in for the desktop backend.
if (import.meta.env.DEV && !('__TAURI_INTERNALS__' in window)) await import('./lib/browserMock')

installNoBrowserDefaults()
installDevErrorKeys()

// One bundle, two windows: the hub and the tray menu (?view=tray-menu).
const view = new URLSearchParams(location.search).get('view')

// Errors outside rendering: the hub shows them; the tray menu has no room, so
// it sends them to the hub (and logs them, in case the hub can't hear).
if (view === 'tray-menu') {
  installGlobalErrorHandlers((thrown, title) => {
    console.error(`[tray menu: ${title}]`, thrown)
    void emitTo('main', TRAY_ERROR, { title: `Tray menu: ${title}`, ...describe(thrown) } satisfies DescribedError).catch(() => {})
  })
} else {
  installGlobalErrorHandlers()
  void listen<DescribedError>(TRAY_ERROR, (e) => showError(e.payload)).catch(() => {})
}
document.documentElement.dataset.view = view ?? 'main'
// Until settings load, follow Windows.
document.documentElement.dataset.motion = 'system'

function Root() {
  const settings = useSettings()
  return (
    <MotionRoot motion={settings?.motion ?? 'system'}>
      {view === 'tray-menu' ? (
        <TrayMenu />
      ) : (
        <ContextMenuProvider>
          <App settings={settings} />
          <ErrorToasts />
          <TooltipLayer />
        </ContextMenuProvider>
      )}
    </MotionRoot>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* Outermost: catches anything the inner boundaries don't, settings included. */}
    <ErrorBoundary name={view ?? 'main'} fallback={(crash) => (view === 'tray-menu' ? <TrayMenuCrash /> : <CrashScreen {...crash} />)}>
      <Root />
    </ErrorBoundary>
  </StrictMode>,
)
