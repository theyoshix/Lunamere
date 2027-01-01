// Dev only, and only when the page runs in a plain browser (no Tauri): a fake
// backend, so the hub's UI can be opened at http://localhost:5174 and checked
// without the desktop app. Settings live in memory; window buttons do nothing.
// main.tsx imports this dynamically, so it never reaches a release build.
import { emit } from '@tauri-apps/api/event'
import { mockIPC, mockWindows } from '@tauri-apps/api/mocks'
import { simulateCancel, simulateInstall, simulateLaunch, simulateUninstall, simulateUpdate } from '@/features/apps/simulate'
import { APPS } from '@/features/tiles/apps'
import type { Settings } from './native'

const settings: Settings = { closeBehavior: 'tray', motion: 'full', packing: 'ordered', installDir: null }

// The pretend install library, remembered like the real one.
const DEFAULT_LIBRARY = 'C:\\Users\\you\\AppData\\Local'
let mockLibrary = DEFAULT_LIBRARY

// Pretend AppData, shaped like a real machine's (sizes in MB).
const MB = 1024 * 1024
type MockFolder = { path: string; label: string; hasContent: boolean; legacy: boolean; mb: number; cacheMb: number }
const mockData: Record<string, MockFolder[]> = {
  inkwell: [
    { path: 'C:\\Users\\you\\AppData\\Local\\app.inkwell.desktop', label: 'Settings, recent projects, dictionaries and AI setup, plus its cache', hasContent: false, legacy: false, mb: 362, cacheMb: 340 },
  ],
  tenelux: [
    { path: 'C:\\Users\\you\\AppData\\Roaming\\Lunamere.Tenelux', label: 'Settings, unsaved work, notes, history and AI conversations', hasContent: true, legacy: false, mb: 0.8, cacheMb: 0 },
    { path: 'C:\\Users\\you\\AppData\\Local\\Lunamere.Tenelux', label: 'Its cache and downloaded language servers', hasContent: false, legacy: false, mb: 886, cacheMb: 664 },
    { path: 'C:\\Users\\you\\AppData\\Roaming\\notepad-omega', label: "Notepad Omega's settings, unsaved work, notes, history and AI conversations", hasContent: true, legacy: true, mb: 0.2, cacheMb: 0 },
    { path: 'C:\\Users\\you\\AppData\\Roaming\\NotepadOmega', label: "Notepad Omega's window position, avatar and chat background", hasContent: false, legacy: true, mb: 0.6, cacheMb: 0 },
    { path: 'C:\\Users\\you\\AppData\\Local\\NotepadOmega', label: "Notepad Omega's cache and downloaded language servers", hasContent: false, legacy: true, mb: 886, cacheMb: 664 },
    { path: 'C:\\Users\\you\\AppData\\Local\\com.notepadOmega', label: 'From an earlier version', hasContent: false, legacy: true, mb: 279, cacheMb: 261 },
    { path: 'C:\\Users\\you\\AppData\\Local\\com.cecil.notepad-omega', label: 'From an earlier version', hasContent: false, legacy: true, mb: 875, cacheMb: 658 },
  ],
  hestia: [
    { path: 'C:\\Users\\you\\AppData\\Roaming\\app.hestia.desktop', label: 'Encryption state for every conversation, and permissions', hasContent: true, legacy: false, mb: 0.4, cacheMb: 0 },
    { path: 'C:\\Users\\you\\AppData\\Local\\app.hestia.desktop', label: "This device's keys, message history and settings, plus its cache", hasContent: true, legacy: false, mb: 212, cacheMb: 180 },
  ],
  'vis-anima': [
    { path: 'C:\\Users\\you\\AppData\\Local\\dev.visanima.studio', label: 'Copies of unsaved work, and its cache', hasContent: true, legacy: false, mb: 64, cacheMb: 51 },
  ],
  'vis-anima-animation-studio': [
    { path: 'C:\\Users\\you\\AppData\\Roaming\\dev.visanima.animation', label: 'Settings, and the list of paintings on their way', hasContent: true, legacy: false, mb: 0.1, cacheMb: 0 },
    { path: 'C:\\Users\\you\\AppData\\Local\\dev.visanima.animation', label: 'Its cache', hasContent: false, legacy: false, mb: 58, cacheMb: 50 },
  ],
  nocturne: [
    { path: 'C:\\Users\\you\\AppData\\Roaming\\app.nocturne.desktop', label: 'Library, playlists, ratings, listening history, settings and pictures', hasContent: true, legacy: false, mb: 148, cacheMb: 0 },
    { path: 'C:\\Users\\you\\AppData\\Local\\app.nocturne.desktop', label: 'Its cache', hasContent: false, legacy: false, mb: 96, cacheMb: 88 },
  ],
}
const report = (id: string) => ({
  running: false,
  // Add ?oldapp to the address to see Notepad Omega still installed.
  legacyInUse: id === 'tenelux' && new URLSearchParams(location.search).has('oldapp') ? 'Notepad Omega' : null,
  folders: (mockData[id] ?? []).map(({ mb, cacheMb, ...f }) => ({ ...f, bytes: mb * MB, cacheBytes: cacheMb * MB })),
})
const wipe = (id: string, which: (f: MockFolder) => boolean) => {
  const all = mockData[id] ?? []
  const gone = all.filter(which)
  mockData[id] = all.filter((f) => !which(f))
  return gone.reduce((n, f) => n + f.mb * MB, 0)
}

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
      case 'update_app':
      case 'uninstall_app':
      case 'cancel_install': {
        const app = APPS.find((x) => x.id === a.id)
        if (cmd === 'install_app') mockLibrary = a.library as string
        if (cmd === 'uninstall_app' && a.deleteData) wipe(a.id as string, (f) => !f.legacy)
        const run = { install_app: simulateInstall, launch_app: simulateLaunch, update_app: simulateUpdate, uninstall_app: simulateUninstall, cancel_install: simulateCancel }[cmd]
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
          version: a.id === 'inkwell' ? '2.0.0-alpha.2' : a.id === 'hestia' ? '0.9.2' : a.id === 'nocturne' || String(a.id).startsWith('vis-anima') ? '0.1.0' : '2.0.0',
          downloadBytes: a.id === 'inkwell' ? 18_300_000 : a.id === 'hestia' ? 25_063_596 : a.id === 'nocturne' ? 7_544_298 : a.id === 'vis-anima-animation-studio' ? 26_370_761 : 18_000_000,
          library,
          target: `${library}\\${name}`,
          isDefault: library === DEFAULT_LIBRARY,
          freeBytes: library.startsWith('D:') ? 1.6e12 : 212e9,
          problem: /program files/i.test(library) ? "The hub can't write there without admin rights, and apps install without them." : null,
        }))
      }
      case 'pick_library':
        return 'D:\\Games'
      case 'data_report':
        return new Promise((r) => setTimeout(() => r(report(a.id as string)), 300))
      case 'clear_cache': {
        const folders = mockData[a.id as string] ?? []
        const freed = folders.filter((f) => !f.legacy).reduce((n, f) => n + f.cacheMb * MB, 0)
        for (const f of folders) if (!f.legacy) (f.mb -= f.cacheMb), (f.cacheMb = 0)
        return new Promise((r) => setTimeout(() => r(freed), 700))
      }
      case 'delete_data': {
        const freed = wipe(a.id as string, (f) => f.legacy === a.legacy)
        return new Promise((r) => setTimeout(() => r(freed), 700))
      }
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
      // Add ?update to the address to see the "Update ready" chip.
      case 'hub_update':
        return new URLSearchParams(location.search).has('update') ? { version: '0.2.0', notes: null } : null
      case 'install_hub_update':
        return new Promise((_, reject) => setTimeout(() => reject('The browser preview can\'t restart.'), 900))
      default:
        console.info('[browser mock]', cmd, args)
        return null
    }
  },
  { shouldMockEvents: true },
)

console.info('[browser mock] No Tauri here: using a fake backend.')
