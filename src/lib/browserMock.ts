// Dev only, and only when the page runs in a plain browser (no Tauri): a fake
// backend, so the hub's UI can be opened at http://localhost:5174 and checked
// without the desktop app. Settings live in memory; window buttons do nothing.
// main.tsx imports this dynamically, so it never reaches a release build.
import { emit } from '@tauri-apps/api/event'
import { mockIPC, mockWindows } from '@tauri-apps/api/mocks'
import { simulateInstall, simulateLaunch, simulateUninstall } from '@/features/apps/simulate'
import { APPS } from '@/features/tiles/apps'
import type { Settings } from './native'

const settings: Settings = { closeBehavior: 'tray', motion: 'full', packing: 'ordered' }

const changed = () => setTimeout(() => void emit('settings-changed', { ...settings }))

mockWindows('main')
mockIPC(
  (cmd, args) => {
    const a = (args ?? {}) as Record<string, unknown>
    switch (cmd) {
      // Apps: nothing installed, and installs and launches are simulated.
      case 'list_apps':
        return []
      case 'install_app':
      case 'launch_app':
      case 'uninstall_app': {
        const app = APPS.find((x) => x.id === a.id)
        const run = { install_app: simulateInstall, launch_app: simulateLaunch, uninstall_app: simulateUninstall }[cmd]
        if (app) run(app)
        return null
      }
      // Nothing to bring forward in a browser.
      case 'focus_app':
        return null
      case 'get_settings':
        return { ...settings }
      case 'set_close_behavior':
        settings.closeBehavior = a.behavior as Settings['closeBehavior']
        changed()
        return { ...settings }
      case 'set_motion':
        settings.motion = a.motion as Settings['motion']
        changed()
        return { ...settings }
      case 'set_packing':
        settings.packing = a.packing as Settings['packing']
        changed()
        return { ...settings }
      case 'plugin:window|is_maximized':
        return false
      default:
        console.info('[browser mock]', cmd, args)
        return null
    }
  },
  { shouldMockEvents: true },
)

console.info('[browser mock] No Tauri here: using a fake backend.')
