// Dev only, and only when the page runs in a plain browser (no Tauri): a fake
// backend, so the hub's UI can be opened at http://localhost:5174 and checked
// without the desktop app. Settings live in memory; window buttons do nothing.
// main.tsx imports this dynamically, so it never reaches a release build.
import { emit } from '@tauri-apps/api/event'
import { mockIPC, mockWindows } from '@tauri-apps/api/mocks'
import { simulateCancel, simulateInstall, simulateLaunch, simulateUninstall } from '@/features/apps/simulate'
import { APPS } from '@/features/tiles/apps'
import type { Settings } from './native'

const settings: Settings = { closeBehavior: 'tray', motion: 'full', packing: 'ordered', installDir: null }

// The pretend install library, remembered like the real one.
const DEFAULT_LIBRARY = 'C:\\Users\\you\\AppData\\Local'
let mockLibrary = DEFAULT_LIBRARY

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
      case 'uninstall_app':
      case 'cancel_install': {
        const app = APPS.find((x) => x.id === a.id)
        if (cmd === 'install_app') mockLibrary = a.library as string
        const run = { install_app: simulateInstall, launch_app: simulateLaunch, uninstall_app: simulateUninstall, cancel_install: simulateCancel }[cmd]
        if (app) run(app)
        return null
      }
      // Nothing to bring forward in a browser.
      case 'focus_app':
        return null
      case 'install_plan': {
        // A pretend folder check: anything under Program Files is refused, as the real one would.
        const library = (a.library as string | null) ?? (a.useDefault ? DEFAULT_LIBRARY : mockLibrary)
        const name = APPS.find((x) => x.id === a.id)?.name ?? a.id
        // A short wait, as the real one fetches the release details.
        return new Promise((r) => setTimeout(r, 450)).then(() => ({
          version: a.id === 'inkwell' ? '2.0.0-alpha.2' : '1.6.41',
          downloadBytes: a.id === 'inkwell' ? 18_300_000 : 18_000_000,
          library,
          target: `${library}\\${name}`,
          isDefault: library === DEFAULT_LIBRARY,
          freeBytes: library.startsWith('D:') ? 1.6e12 : 212e9,
          problem: /program files/i.test(library) ? "The hub can't write there without admin rights, and apps install without them." : null,
        }))
      }
      case 'pick_library':
        return 'D:\\Games'
      case 'open_releases':
        console.info('[mock] would open the releases page for', a.id)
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
