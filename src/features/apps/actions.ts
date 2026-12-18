// What clicking a card does: install the app, launch it, or switch to it
// if it's already open. Uninstalling
// goes through a confirmation first (UninstallConfirm). The backend does
// the work and reports each step as an app-status event (see sync.ts).
import type { AppEntry } from '@/features/tiles/apps'
import { reportError } from '@/lib/errors'
import { focusApp, installApp, launchApp, uninstallApp } from '@/lib/native'
import { useSyncExternalStore } from 'react'
import { getStatus } from './status'

export async function primaryAction(app: AppEntry) {
  const status = getStatus(app.id)
  try {
    if (status.kind === 'notInstalled') await installApp(app.id)
    else if (status.kind === 'installed') await launchApp(app.id)
    else if (status.kind === 'running') await focusApp(app.id)
  } catch (e) {
    const verb = status.kind === 'notInstalled' ? 'install' : status.kind === 'running' ? 'switch to' : 'launch'
    reportError(e, `Couldn't ${verb} ${app.name}`)
  }
}

// The app waiting for the uninstall confirmation, if any.
let pending: AppEntry | null = null
const listeners = new Set<() => void>()
const changed = () => listeners.forEach((l) => l())

export function requestUninstall(app: AppEntry) {
  pending = app
  changed()
}

export function cancelUninstall() {
  pending = null
  changed()
}

export async function confirmUninstall() {
  const app = pending
  pending = null
  changed()
  if (!app) return
  try {
    await uninstallApp(app.id)
  } catch (e) {
    reportError(e, `Couldn't uninstall ${app.name}`)
  }
}

export function usePendingUninstall() {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => pending,
  )
}
