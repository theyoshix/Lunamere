// Browser dev only: a fake install and launch, so the card animations can be
// seen at http://localhost:5174 without the desktop app. The browser mock
// (lib/browserMock.ts) answers install_app and launch_app with these. Timings are roughly what a real
// download, check and silent install of a ~10 MB app feel like.
// Ctrl+Shift+Backspace resets every app to not installed (Ctrl+Shift+R would
// reload the page in the browser).
import type { AppEntry } from '@/features/tiles/apps'
import { getStatus, resetStatuses, setStatus } from './status'

/** The apps' real current versions, so the simulation shows true numbers. */
const VERSIONS: Record<string, string> = {
  inkwell: '2.0.0-alpha.2',
  tenelux: '2.0.0',
  hestia: '0.9.2',
  nocturne: '0.1.0',
  'vis-anima': '0.1.0',
}
/** Add ?newer to the address, and installing Vis Anima finds an update waiting. */
const NEWER = new URLSearchParams(location.search).has('newer') ? '0.2.0' : null
const updateFor = (app: AppEntry, version: string) => (app.hubUpdates && NEWER !== version ? NEWER : null)
const DOWNLOAD_MS = 4200
const VERIFY_MS = 900
const INSTALL_MS = 1600
const LAUNCH_MS = 1400
const UNINSTALL_MS = 3000
/** How long the simulated app stays open before it "quits". */
const RUN_MS = 20_000

const timers = new Set<number>()
const later = (ms: number, fn: () => void) => {
  const t = window.setTimeout(() => {
    timers.delete(t)
    fn()
  }, ms)
  timers.add(t)
}

export function simulateInstall(app: AppEntry) {
  const version = VERSIONS[app.id] ?? '1.0.0'
  const start = performance.now()
  // Download progress isn't smooth in real life either: bursts and stalls.
  const tick = () => {
    if (getStatus(app.id).kind !== 'installing') return
    const t = Math.min(1, (performance.now() - start) / DOWNLOAD_MS)
    const eased = t < 1 ? Math.min(0.999, t ** 0.85 + Math.sin(t * 19) * 0.015) : 1
    if (t < 1) {
      setStatus(app.id, { kind: 'installing', phase: 'downloading', progress: eased * 0.8 })
      later(90 + Math.random() * 160, tick)
      return
    }
    setStatus(app.id, { kind: 'installing', phase: 'verifying', progress: 0.84 })
    later(VERIFY_MS, () => {
      if (getStatus(app.id).kind !== 'installing') return
      setStatus(app.id, { kind: 'installing', phase: 'installing', progress: 0.9 })
      later(INSTALL_MS / 2, () => setStatus(app.id, { kind: 'installing', phase: 'installing', progress: 0.97 }))
      later(INSTALL_MS, () => setStatus(app.id, { kind: 'installed', version, lastOpened: null, update: updateFor(app, version) }))
    })
  }
  setStatus(app.id, { kind: 'installing', phase: 'downloading', progress: 0 })
  later(120, tick)
}

export function simulateUpdate(app: AppEntry) {
  const status = getStatus(app.id)
  if (status.kind !== 'installed' || !status.update) return
  const { version, update } = status
  const start = performance.now()
  const tick = () => {
    if (getStatus(app.id).kind !== 'updating') return
    const t = Math.min(1, (performance.now() - start) / DOWNLOAD_MS)
    if (t < 1) {
      setStatus(app.id, { kind: 'updating', version, phase: 'downloading', progress: t * 0.8 })
      later(120, tick)
      return
    }
    setStatus(app.id, { kind: 'updating', version, phase: 'installing', progress: 0.9 })
    later(INSTALL_MS, () => setStatus(app.id, { kind: 'installed', version: update, lastOpened: null, update: null }))
  }
  setStatus(app.id, { kind: 'updating', version, phase: 'downloading', progress: 0 })
  later(120, tick)
}

/** Like the real one: only while downloading or checking. */
export function simulateCancel(app: AppEntry) {
  const status = getStatus(app.id)
  if (status.kind === 'installing' && status.phase !== 'installing') setStatus(app.id, { kind: 'notInstalled' })
  if (status.kind === 'updating' && status.phase !== 'installing')
    setStatus(app.id, { kind: 'installed', version: status.version, lastOpened: null, update: updateFor(app, status.version) })
}

export function simulateLaunch(app: AppEntry) {
  const status = getStatus(app.id)
  if (status.kind !== 'installed') return
  const { version } = status
  setStatus(app.id, { kind: 'launching', version })
  later(LAUNCH_MS, () => {
    setStatus(app.id, { kind: 'running', version, update: updateFor(app, version) })
    later(RUN_MS, () => {
      if (getStatus(app.id).kind === 'running') setStatus(app.id, { kind: 'installed', version, lastOpened: Date.now(), update: updateFor(app, version) })
    })
  })
}

export function simulateUninstall(app: AppEntry) {
  const status = getStatus(app.id)
  if (status.kind !== 'installed') return
  setStatus(app.id, { kind: 'uninstalling', version: status.version })
  later(UNINSTALL_MS, () => setStatus(app.id, { kind: 'notInstalled' }))
}

if (import.meta.env.DEV) {
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && e.key === 'Backspace') {
      e.preventDefault()
      timers.forEach((t) => window.clearTimeout(t))
      timers.clear()
      resetStatuses()
    }
  })
}
