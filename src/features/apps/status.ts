// What each app is doing, as the hub sees it. The card animates these states.
// For now a dev simulation drives them (simulate.ts); the real installer and
// launcher will report the same states, so the visuals don't change.
import { useSyncExternalStore } from 'react'

export type InstallPhase = 'downloading' | 'verifying' | 'installing'

export type AppStatus =
  | { kind: 'notInstalled' }
  | { kind: 'installing'; phase: InstallPhase; /** 0..1 */ progress: number }
  | { kind: 'installed'; version: string; lastOpened: number | null; /** A newer version the hub can install. */ update?: string | null }
  | { kind: 'launching'; version: string }
  | { kind: 'running'; version: string; update?: string | null }
  | { kind: 'updating'; /** The one being replaced. */ version: string; phase: InstallPhase; progress: number }
  | { kind: 'uninstalling'; version: string }

const NOT_INSTALLED: AppStatus = { kind: 'notInstalled' }
const statuses = new Map<string, AppStatus>()
const listeners = new Set<() => void>()

export function getStatus(id: string): AppStatus {
  return statuses.get(id) ?? NOT_INSTALLED
}

export function setStatus(id: string, status: AppStatus) {
  statuses.set(id, status)
  listeners.forEach((l) => l())
}

export function resetStatuses() {
  statuses.clear()
  listeners.forEach((l) => l())
}

export function useAppStatus(id: string): AppStatus {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => getStatus(id),
  )
}

/** The newer version waiting for this app, if any. */
export function updateOf(status: AppStatus): string | null {
  return ('update' in status && status.update) || null
}

/** The version shown for installed, launching and running apps. */
export function versionOf(status: AppStatus): string | null {
  return 'version' in status ? status.version : null
}
